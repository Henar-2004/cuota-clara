import { LIGAS, descargar, temporada, parecido } from './comun.mjs';
import { Liga, lineas, destacadas, acierta, SEGURIDAD } from './modelo.mjs';

const SLUG = { E0: 'epl', E1: 'championship', SP1: 'la-liga', I1: 'serie-a', D1: 'bundesliga', F1: 'ligue-1', P1: 'primeira-liga', N1: 'eredivisie', T1: 'super-lig', SC0: 'scottish-premiership' };
const DIAS = 7;

export async function leerCalendario(avisos) {
  const anio = 2000 + Number(temporada().slice(0, 2)), out = [];
  await Promise.all(Object.entries(SLUG).map(async ([liga, s]) => {
    try {
      const t = await descargar(`https://fixturedownload.com/feed/json/${s}-${anio}`);
      for (const x of JSON.parse(t ?? '[]')) out.push({ liga, fecha: new Date(x.DateUtc.replace(' ', 'T')).toISOString(), local: x.HomeTeam, visitante: x.AwayTeam, gl: x.HomeTeamScore, gv: x.AwayTeamScore });
    } catch { avisos.push(`${LIGAS[liga].nombre}: no se pudo leer el calendario.`); }
  }));
  return out;
}

// Une los nombres de las dos fuentes comparando resultados ya jugados (mismo día, campo y marcador).
export function traducir(calendario, res) {
  const votos = {};
  const porLiga = Object.groupBy(res, (r) => r.liga);
  for (const c of calendario) {
    if (c.gl === null || c.gl === undefined) continue;
    const t = Date.parse(c.fecha);
    for (const r of porLiga[c.liga] ?? []) if (r.gl === c.gl && r.gv === c.gv && Math.abs(Date.parse(r.fecha) - t) < 20 * 3600e3) {
      for (const [a, b] of [[c.local, r.local], [c.visitante, r.visitante]]) { const v = votos[`${c.liga}|${a}`] ??= {}; v[b] = (v[b] ?? 0) + 1; }
    }
  }
  return (liga, n) => {
    const v = Object.entries(votos[`${liga}|${n}`] ?? {}).sort((a, b) => b[1] - a[1]);
    if (v.length && v[0][1] >= 3 && v[0][1] > (v[1]?.[1] ?? 0)) return v[0][0];
    const eq = [...new Set((porLiga[liga] ?? []).map((r) => r.local))].map((x) => [x, parecido(n, x)]).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1]);
    return eq.length && eq[0][1] > (eq[1]?.[1] ?? 0) ? eq[0][0] : null;
  };
}

export function pronosticar(jugados, res, calendario, agenda, ahora = Date.now()) {
  const ligas = {};
  for (const p of [...jugados].sort((a, b) => a.dia - b.dia)) (ligas[p.liga] ??= new Liga()).sumar(p);
  const tr = traducir(calendario, res), en = (p) => { const t = Date.parse(p.fecha); return t > ahora && t < ahora + DIAS * 864e5; };
  const lista = agenda.filter(en);
  for (const c of calendario.filter(en)) {
    const local = tr(c.liga, c.local), visitante = tr(c.liga, c.visitante);
    if (local && visitante && !lista.some((x) => x.liga === c.liga && x.local === local && x.visitante === visitante)) lista.push({ liga: c.liga, fecha: c.fecha, local, visitante, arbitro: null });
  }
  return lista.flatMap((p) => {
    const prev = ligas[p.liga]?.prever(p.local, p.visitante, p.arbitro, Math.floor(Date.parse(p.fecha) / 864e5));
    if (!prev) return [];
    const r3 = (x) => +x.toFixed(3), prep = (l) => ({ ...l, p: r3(l.p), base: r3(l.base), min: Math.ceil((SEGURIDAD / l.p) * 100) / 100 });
    const ls = lineas(prev), red = (f) => Object.fromEntries(Object.entries(prev).map(([k, x]) => [k, x[f].map((y) => +y.toFixed(2))]));
    return [{ ...p, medias: red('medias'), liga_media: red('liga'), destacadas: destacadas(ls).map(prep), lineas: ls.filter((l) => l.p >= 0.5 && l.p <= 0.85).map(prep) }];
  }).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Se apunta la primera versión dentro de las 48 h previas y ya no se cambia.
export function comprobar(lista, pronosticos, jugados, ahora = Date.now()) {
  for (const p of pronosticos) {
    const id = [p.liga, p.local, p.visitante, p.fecha.slice(0, 7)].join('|');
    if (Date.parse(p.fecha) > ahora + 48 * 3600e3 || lista.some((x) => x.id === id)) continue;
    for (const d of p.destacadas) lista.push({ id, liga: p.liga, fecha: p.fecha, local: p.local, visitante: p.visitante, ...d });
  }
  for (const x of lista) {
    if (x.jid || x.ok !== undefined || Date.parse(x.fecha) + 2 * 3600e3 > ahora) continue;
    const j = jugados.find((r) => r.liga === x.liga && r.local === x.local && r.visitante === x.visitante && Math.abs(Date.parse(r.fecha) - Date.parse(x.fecha)) < 45 * 864e5);
    if (!j) continue;
    x.ok = acierta(x, j.v); x.real = x.lado === null ? j.v[x.k][0] + j.v[x.k][1] : j.v[x.k][x.lado];
  }
  return lista;
}
