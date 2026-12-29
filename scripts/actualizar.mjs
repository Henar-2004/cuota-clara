import { writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LIGAS, CASAS_CSV, CASAS_ES, csv, trio, descargar, temporada, fechaUTC, leerJSON, buscarPartido, parecido } from './comun.mjs';
import { pronosticar, leerCalendario, comprobar, traducir } from './pronosticos.mjs';
import { descargarCuotas, leerCuotas } from './cuotas.mjs';
import { leerJugadores, anadirJugadores, comprobarJugadores } from './jugadores.mjs';
import { filaAPartido } from './modelo.mjs';
import { probPrudente, probabilidades, oportunidad, ventaja } from '../public/motor.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATOS = path.join(RAIZ, 'public', 'datos.json');
const HIST = path.join(RAIZ, 'public', 'historial.json');
const ACIERTOS = path.join(RAIZ, 'public', 'aciertos.json');
const FD = 'https://www.football-data.co.uk';
const HORAS_VISTA = 72;

// Diez casas = 1 crédito por liga con partidos.
const CASAS_API = { williamhill: 'William Hill', winamax_fr: 'Winamax', sport888: '888sport', betfair_sb_uk: 'Betfair', bwin_de: 'Bwin',
  betsson: 'Betsson', unibet_fr: 'Unibet', marathonbet: 'Marathonbet', pinnacle: 'Pinnacle', betfair_ex_eu: 'Betfair Exchange' };
const EXPERTAS = ['pinnacle', 'betfair_ex_eu'];

async function guardar(ruta, obj) {
  await writeFile(ruta + '.tmp', JSON.stringify(obj));
  await rename(ruta + '.tmp', ruta);
}

export function desdeCSV(filas) {
  return filas.filter((r) => LIGAS[r.Div]).map((r) => {
    const casas = {};
    for (const [k, n] of Object.entries(CASAS_CSV)) { const o = trio(r, k); if (o) casas[n] = o; }
    const prob = probPrudente(trio(r, 'Avg'), trio(r, 'BFE') ?? trio(r, 'PS'));
    return { liga: r.Div, fecha: fechaUTC(r.Date, r.Time), local: r.HomeTeam, visitante: r.AwayTeam, casas, prob };
  }).filter((p) => p.prob);
}

export function desdeAPI(liga, eventos, ahora = Date.now()) {
  return eventos.map((e) => {
    const todas = {};
    for (const b of e.bookmakers ?? []) {
      if (ahora - Date.parse(b.last_update) > 3 * 3600e3) continue; // cuota caducada
      const m = b.markets?.find((x) => x.key === 'h2h');
      const o = [e.home_team, 'Draw', e.away_team].map((n) => m?.outcomes.find((x) => x.name === n)?.price);
      if (o.every((x) => x > 1)) todas[b.key] = o;
    }
    const experta = EXPERTAS.map((k) => todas[k]).find(Boolean);
    const casas = Object.fromEntries(Object.entries(todas).filter(([k]) => !EXPERTAS.includes(k) && CASAS_API[k]).map(([k, o]) => [CASAS_API[k], o]));
    const v = Object.values(casas);
    const media = v.length >= 4 ? [0, 1, 2].map((i) => v.reduce((s, o) => s + o[i], 0) / v.length) : null;
    return { liga, fecha: new Date(e.commence_time).toISOString(), local: e.home_team, visitante: e.away_team, casas, prob: probPrudente(media, experta) };
  }).filter((p) => p.prob);
}

async function leerAPI(clave, avisos) {
  const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
  const porLiga = {};
  for (const [id, l] of Object.entries(LIGAS)) {
    const q = new URLSearchParams({ apiKey: clave, bookmakers: Object.keys(CASAS_API).join(','), markets: 'h2h', oddsFormat: 'decimal',
      commenceTimeFrom: iso(Date.now()), commenceTimeTo: iso(Date.now() + HORAS_VISTA * 3600e3) });
    try {
      const r = await fetch(`https://api.the-odds-api.com/v4/sports/${l.api}/odds?${q}`, { signal: AbortSignal.timeout(20000) });
      if (r.status === 401 || r.status === 429) { avisos.push('La clave de The Odds API no es válida o se han agotado sus créditos. Se usa la fuente gratuita.'); break; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const p = desdeAPI(id, await r.json());
      if (p.length) porLiga[id] = p;
      const quedan = r.headers.get('x-requests-remaining');
      if (quedan !== null && Number(quedan) < 5) { avisos.push('Quedan muy pocos créditos de The Odds API este mes.'); break; }
    } catch (e) { avisos.push(`${l.nombre}: no se pudieron leer las cuotas en directo.`); }
  }
  return porLiga;
}

function forma(equipo, liga, res, antes) {
  const suyos = res.filter((r) => r.liga === liga && r.fecha < antes);
  const nombres = [...new Set(suyos.flatMap((r) => [r.local, r.visitante]))];
  const cand = nombres.map((n) => [n, parecido(equipo, n)]).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1]);
  if (!cand.length || (cand[1] && cand[1][1] === cand[0][1])) return null;
  const n = cand[0][0];
  return suyos.filter((r) => r.local === n || r.visitante === n).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-5).map((r) => {
    const [gf, gc] = r.local === n ? [r.gl, r.gv] : [r.gv, r.gl];
    return { r: gf > gc ? 'G' : gf < gc ? 'P' : 'E', gf, gc };
  });
}

export function liquidar(historial, res, ahora = Date.now()) {
  for (const h of historial) {
    if (h.resultado || Date.parse(h.fecha) + 2 * 3600e3 > ahora) continue;
    const r = buscarPartido(h, res);
    if (!r) continue;
    h.marcador = `${r.gl}-${r.gv}`;
    const x = h.extra, gana = !x ? (r.gl > r.gv ? 0 : r.gl === r.gv ? 1 : 2) === h.i : (x.t === 'ou' ? r.gl + r.gv > x.linea : r.gl > 0 && r.gv > 0) === x.si;
    h.resultado = gana ? 'ganada' : 'perdida';
    if (r.cierre && !x) h.vsCierre = ventaja(r.cierre[h.i], h.cuota);
  }
  return historial;
}

export async function actualizar({ forzar = false } = {}) {
  const clave = process.env.ODDS_API_KEY?.trim();
  const previo = await leerJSON(DATOS, null);
  // Con clave se espera 20 h para no gastar los créditos gratuitos al reabrir la app.
  if (!forzar && previo && Date.now() - Date.parse(previo.actualizado) < (clave ? 20 : 3) * 3600e3) return previo;

  const historial = await leerJSON(HIST, []);
  const avisos = [];
  const ids = Object.keys(LIGAS), bajar = (n) => Promise.all(ids.map((l) => descargar(`${FD}/mmz4281/${temporada(new Date(), n)}/${l}.csv`)
    .catch(() => { avisos.push(`${LIGAS[l].nombre}: no se pudieron leer los resultados.`); return null; })));
  const [fx, temporadas, pasada, calendario, porJugador, hoy] = await Promise.all([descargar(`${FD}/fixtures.csv`), bajar(0), bajar(1), leerCalendario(avisos), leerJugadores(avisos), descargarCuotas(avisos)]);
  const res = temporadas.flatMap((t) => (t ? csv(t) : [])).filter((r) => LIGAS[r.Div] && /^\d+$/.test(r.FTHG) && /^\d+$/.test(r.FTAG)).map((r) => ({
    liga: r.Div, fecha: fechaUTC(r.Date, r.Time), local: r.HomeTeam, visitante: r.AwayTeam, gl: +r.FTHG, gv: +r.FTAG,
    cierre: probabilidades(trio(r, 'BFEC') ?? trio(r, 'AvgC')),
  }));

  const ahora = Date.now();
  const tr = traducir([...calendario, ...Object.entries(porJugador).flatMap(([liga, ps]) => ps.map((p) => ({ liga, fecha: `${p.fecha}T17:00:00.000Z`, local: p.eq[0], visitante: p.eq[1], gl: p.goles[0], gv: p.goles[1] })))], res);
  const api = clave ? await leerAPI(clave, avisos) : {}, diarias = {};
  for (const [l, [f, m]] of Object.entries(hoy)) { const p = leerCuotas(l, f, m, tr, ahora); if (p.length && !api[l]) diarias[l] = p; }
  // Cada liga sale de UNA fuente: mezclar cuotas de horas distintas crearía chollos falsos.
  const partidos = [...desdeCSV(csv(fx ?? '')).filter((p) => !api[p.liga] && !diarias[p.liga]), ...Object.values(api).flat(), ...Object.values(diarias).flat()]
    .filter((p) => Date.parse(p.fecha) > ahora).sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const p of partidos) {
    p.id = [p.fecha.slice(0, 10), p.liga, p.local, p.visitante].join('|');
    p.fuente = api[p.liga] ? 'api' : diarias[p.liga] ? 'diaria' : 'csv';
    p.prob = p.prob.map((x) => +x.toFixed(5));
    p.forma = [forma(p.local, p.liga, res, p.fecha), forma(p.visitante, p.liga, res, p.fecha)];
  }

  // El historial guarda la primera cuota vista y no se retoca: así el registro es honesto.
  for (const p of partidos) {
    const o = oportunidad(p, CASAS_ES);
    if (o && !historial.some((h) => h.id === p.id || (h.liga === p.liga && buscarPartido(h, [p])))) {
      historial.push({ id: p.id, liga: p.liga, fecha: p.fecha, local: p.local, visitante: p.visitante, i: o.i, ...(o.i > 2 ? { extra: (({ t, linea, si }) => ({ t, linea, si }))(p.extras[o.i - 3]) } : {}), cuota: o.cuota, casa: o.casa, v: +o.v.toFixed(4), nivel: o.nivel, visto: new Date(ahora).toISOString() });
    }
  }
  liquidar(historial, res, ahora);

  const filas = [...pasada, ...temporadas].flatMap((t) => (t ? csv(t) : [])).filter((r) => LIGAS[r.Div] && r.Date);
  const jugados = filas.map((r) => filaAPartido(r, fechaUTC(r.Date, r.Time))).filter(Boolean);
  const agenda = csv(fx ?? '').filter((r) => LIGAS[r.Div]).map((r) => ({ liga: r.Div, fecha: fechaUTC(r.Date, r.Time), local: r.HomeTeam, visitante: r.AwayTeam, arbitro: r.Referee?.trim() || null }));
  const pronosticos = pronosticar(jugados, res, calendario, agenda, ahora);
  const titulares = anadirJugadores(pronosticos, porJugador, res);
  const aciertos = comprobar(await leerJSON(ACIERTOS, []), pronosticos, jugados, ahora);
  await guardar(ACIERTOS, comprobarJugadores(aciertos, pronosticos, titulares, ahora));

  const datos = { pronosticos, actualizado: new Date(ahora).toISOString(), directo: Object.keys(api).length > 0, avisos,
    ligas: Object.fromEntries(Object.entries(LIGAS).map(([k, l]) => [k, { nombre: l.nombre, pais: l.pais }])), casasES: CASAS_ES, partidos };
  await guardar(HIST, historial);
  await guardar(DATOS, datos);
  return datos;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(path.join(RAIZ, '.env')); } catch {}
  const d = await actualizar({ forzar: process.argv.includes('--forzar') });
  console.log(`${d.pronosticos.length} partidos con pronóstico, ${d.partidos.length} con cuotas, ${d.partidos.filter((p) => oportunidad(p, CASAS_ES)).length} oportunidades. ${d.avisos.join(' ')}`);
}
