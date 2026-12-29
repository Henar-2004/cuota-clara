// Remates por jugador a partir de open-matchday (CSV abierto, uso no comercial con atribución).
import { LIGAS, csv, descargar, temporada } from './comun.mjs';
import { traducir } from './pronosticos.mjs';
import { probMas, SEGURIDAD } from './modelo.mjs';

const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data';
export const CARPETA = { E0: 'ENG_1_premier-league', E1: 'ENG_2_championship', SP1: 'ESP_1_la-liga', I1: 'ITA_1_serie-a', D1: 'GER_1_bundesliga', F1: 'FRA_1_ligue-1',
  P1: 'POR_1_primeira-liga', N1: 'NED_1_eredivisie', B1: 'BEL_1_pro-league', T1: 'TUR_1_super-lig', SC0: 'SCO_1_premiership', G1: 'GRE_1_super-league' };
export const TIPOS = { re: { col: 'shots', lineas: [0.5, 1.5, 2.5, 3.5] }, rp: { col: 'sot', lineas: [0.5, 1.5] } };
// K: titularidades «de jugador medio de su puesto» que se suman por prudencia. KR: lo mismo con el rival. Salen de backtest-jugadores.mjs.
export const AJUSTE_J = { re: { K: 4, KR: 5, phi: 1.2 }, rp: { K: 9, KR: 10, phi: 1.1 } };

export const grupo = (pos) => { const p = pos.split('-')[0]; return p === 'G' ? 'G' : /^(CD|LB|RB|D|SW|LWB|RWB)$/.test(p) ? 'D' : /F$|^ST$|^S$|^F$/.test(p) ? 'F' : /^(AM|LM|RM|LW|RW)$/.test(p) ? 'A' : 'M'; };

// De filas de jugadores a partidos con los titulares de cada lado y el marcador.
export function aPartidos(filas) {
  const m = new Map();
  for (const r of filas) {
    const id = `${r.date}|${r.home}|${r.away}`, k = r.side === 'H' ? 0 : 1;
    if (!m.has(id)) m.set(id, { fecha: r.date, dia: Math.floor(Date.parse(r.date) / 864e5), eq: [r.home, r.away], goles: [0, 0], tit: [[], []], tot: [{ re: 0, rp: 0 }, { re: 0, rp: 0 }] });
    const p = m.get(id), re = Number(r.shots), rp = Number(r.sot);
    if (r.shots === '' || r.sot === '' || Number.isNaN(re + rp)) continue;
    p.goles[k] += Number(r.goals) || 0; p.goles[1 - k] += Number(r.own_goals) || 0;
    p.tot[k].re += re; p.tot[k].rp += rp;
    if (r.starter === '1') p.tit[k].push({ id: r.player_id, n: r.name, g: grupo(r.position), re, rp });
  }
  return [...m.values()].filter((p) => p.tit.every((t) => t.length === 11)).sort((a, b) => a.dia - b.dia);
}

export class LigaJ {
  constructor() { this.j = {}; this.g = {}; this.e = {}; this.lado = [{ re: 0, rp: 0 }, { re: 0, rp: 0 }]; this.n = 0; }
  // Media esperada de un titular ante un rival. k: 0 en casa, 1 fuera.
  prever(id, equipoRival, k, t, aj = AJUSTE_J) {
    const j = this.j[id], g = j && this.g[j.g], a = aj[t]; if (!g || this.n < 25) return null;
    const media = (j[t] + a.K * (g[t] / g.n)) / (j.n + a.K);
    const liga = (this.lado[0][t] + this.lado[1][t]) / (2 * this.n), r = this.e[equipoRival];
    const rival = r ? (r[t] + a.KR * liga) / ((r.n + a.KR) * liga) : 1;
    return media * rival * (this.lado[k][t] / this.n / liga);
  }
  sumar(p) {
    for (const k of [0, 1]) {
      for (const x of p.tit[k]) {
        const j = this.j[x.id] ??= { n: 0, re: 0, rp: 0 }, g = this.g[x.g] ??= { n: 0, re: 0, rp: 0 };
        for (const o of [j, g]) { o.n++; o.re += x.re; o.rp += x.rp; }
        j.g = x.g; j.nombre = x.n; j.equipo = p.eq[k]; (j.fechas ??= []).push(p.dia);
      }
      const r = this.e[p.eq[k]] ??= { n: 0, re: 0, rp: 0, dias: [] }; r.n++; r.dias.push(p.dia);
      for (const t of ['re', 'rp']) { r[t] += p.tot[1 - k][t]; this.lado[k][t] += p.tot[k][t]; }
    }
    this.n++;
  }
  // Titulares habituales: 5+ titularidades, 3 de los últimos 5 partidos y 1 de los 2 últimos.
  habituales(equipo) {
    const d = this.e[equipo]?.dias.slice(-5) ?? [];
    return Object.entries(this.j).filter(([, j]) => j.equipo === equipo && j.g !== 'G' && j.n >= 5 && d.filter((x) => j.fechas.includes(x)).length >= 3 && d.slice(-2).some((x) => j.fechas.includes(x)));
  }
}

export function apuestasJugador(liga, equipo, rival, k, aj = AJUSTE_J) {
  return liga.habituales(equipo).flatMap(([id, j]) => Object.entries(TIPOS).flatMap(([t, { lineas }]) => {
    const mu = liga.prever(id, rival, k, t, aj); if (mu === null) return [];
    const g = liga.g[j.g], r = liga.e[rival], base = (x) => probMas(g[t] / g.n, aj[t].phi, x);
    return lineas.map((linea) => ({ base: base(linea), rival: r ? r[t] / r.n : null, normal: (liga.lado[0][t] + liga.lado[1][t]) / (2 * liga.n), k: t, lado: k, id, jugador: j.nombre, n: j.n, media: j[t] / j.n, linea, mas: true, p: probMas(mu, aj[t].phi, linea) })).filter((l) => l.p >= 0.5 && l.p <= 0.85);
  }));
}

export async function leerJugadores(avisos) {
  const out = {};
  await Promise.all(Object.entries(CARPETA).map(async ([l, c]) => {
    try { const t = await descargar(`${BASE}/${c}/players_${temporada()}.csv`); if (t) out[l] = aPartidos(csv(t)); }
    catch { avisos.push(`${LIGAS[l].nombre}: no se pudieron leer los remates de jugadores.`); }
  }));
  return out;
}

// Añade a cada partido hasta 6 apuestas de jugadores (una por jugador) y marca la más destacada.
export function anadirJugadores(pronosticos, porLiga, res) {
  const lista = Object.entries(porLiga).flatMap(([liga, ps]) => ps.map((p) => ({ liga, fecha: `${p.fecha}T17:00:00.000Z`, local: p.eq[0], visitante: p.eq[1], gl: p.goles[0], gv: p.goles[1], p })));
  const tr = traducir(lista, res), ligas = {};
  for (const x of lista) { const p = { ...x.p, eq: x.p.eq.map((n) => tr(x.liga, n) ?? n) }; (ligas[x.liga] ??= new LigaJ()).sumar(p); }
  for (const m of pronosticos) {
    const L = ligas[m.liga]; m.jugadores = [];
    if (!L) continue;
    const mejor = {};
    for (const [k, eq, rival] of [[0, m.local, m.visitante], [1, m.visitante, m.local]]) for (const a of apuestasJugador(L, eq, rival, k)) {
      if (a.p < 0.55 || a.p > 0.8 || a.p - a.base < 0.05) continue;
      if (!mejor[a.id] || a.p - a.base > mejor[a.id].p - mejor[a.id].base) mejor[a.id] = a;
    }
    const r = (x, n = 3) => (x === null ? null : +x.toFixed(n));
    m.jugadores = Object.values(mejor).sort((a, b) => b.p - b.base - (a.p - a.base)).slice(0, 6)
      .map((a) => ({ ...a, p: r(a.p), base: r(a.base), media: r(a.media, 2), rival: r(a.rival, 2), normal: r(a.normal, 2), min: Math.ceil((SEGURIDAD / a.p) * 100) / 100 }));
  }
  // Para comprobar aciertos: quién fue titular y cuánto remató.
  return lista.map((x) => ({ liga: x.liga, fecha: x.fecha, local: tr(x.liga, x.local) ?? x.local, visitante: tr(x.liga, x.visitante) ?? x.visitante, tit: x.p.tit }));
}

export function comprobarJugadores(lista, pronosticos, jugados, ahora = Date.now()) {
  for (const m of pronosticos) {
    const id = [m.liga, m.local, m.visitante, m.fecha.slice(0, 7), 'J'].join('|');
    if (Date.parse(m.fecha) > ahora + 48 * 3600e3 || lista.some((x) => x.id === id)) continue;
    for (const { id: jid, jugador, k, lado, linea, mas, p, min } of m.jugadores.slice(0, 2)) lista.push({ id, liga: m.liga, fecha: m.fecha, local: m.local, visitante: m.visitante, jid, jugador, k, lado, linea, mas, p, min });
  }
  for (const x of lista) {
    if (!x.jid || x.ok !== undefined || Date.parse(x.fecha) + 2 * 3600e3 > ahora) continue;
    const j = jugados.find((r) => r.liga === x.liga && r.local === x.local && r.visitante === x.visitante && Math.abs(Date.parse(r.fecha) - Date.parse(x.fecha)) < 45 * 864e5);
    if (!j) continue;
    const t = j.tit[x.lado].find((y) => y.id === x.jid);
    x.ok = t ? t[x.k] > x.linea : null; // null: no fue titular, no cuenta
    if (t) x.real = t[x.k];
  }
  return lista;
}
