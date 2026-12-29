import { readFile } from 'node:fs/promises';

export const LIGAS = {
  E0: { nombre: 'Premier League', pais: 'Inglaterra', api: 'soccer_epl' },
  SP1: { nombre: 'LaLiga', pais: 'España', api: 'soccer_spain_la_liga' },
  I1: { nombre: 'Serie A', pais: 'Italia', api: 'soccer_italy_serie_a' },
  D1: { nombre: 'Bundesliga', pais: 'Alemania', api: 'soccer_germany_bundesliga' },
  F1: { nombre: 'Ligue 1', pais: 'Francia', api: 'soccer_france_ligue_one' },
  P1: { nombre: 'Liga Portugal', pais: 'Portugal', api: 'soccer_portugal_primeira_liga' },
  N1: { nombre: 'Eredivisie', pais: 'Países Bajos', api: 'soccer_netherlands_eredivisie' },
  B1: { nombre: 'Pro League', pais: 'Bélgica', api: 'soccer_belgium_first_div' },
  T1: { nombre: 'Süper Lig', pais: 'Turquía', api: 'soccer_turkey_super_league' },
  E1: { nombre: 'Championship', pais: 'Inglaterra', api: 'soccer_efl_champ' },
  SC0: { nombre: 'Premiership', pais: 'Escocia', api: 'soccer_spl' },
  G1: { nombre: 'Super League', pais: 'Grecia', api: 'soccer_greece_super_league' },
};

// Casas en los CSV de football-data.co.uk
export const CASAS_CSV = {
  B365: 'Bet365', BW: 'Bwin', WH: 'William Hill', '1XB': '1xBet', BFD: 'Betfred', BV: 'BetVictor',
  VC: 'BetVictor', PP: 'Paddy Power', SKB: 'Sky Bet', BMGM: 'BetMGM', CL: 'Coral', LB: 'Ladbrokes', IW: 'Interwetten', BF: 'Betfair',
};

// Marcadas por defecto; el usuario puede cambiarlas en la app.
export const CASAS_ES = ['Bet365'];

export function csv(texto) {
  const [cab, ...filas] = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.replace(/,/g, '').trim());
  if (!cab) return [];
  const col = cab.split(',');
  return filas.map((l) => { const v = l.split(','); return Object.fromEntries(col.map((c, i) => [c, v[i] ?? ''])); });
}

export function trio(r, pref) {
  const o = ['H', 'D', 'A'].map((x) => Number(r[pref + x]));
  return o.every((x) => x > 1) ? o : null;
}

export async function descargar(url, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= intentos) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * i));
    }
  }
}

export function temporada(d = new Date(), atras = 0) {
  const a = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0) - atras;
  return `${String(a).slice(2)}${String(a + 1).slice(2)}`;
}

// football-data publica hora de Reino Unido: se pasa a UTC (con horario de verano).
export function fechaUTC(fecha, hora) {
  const [d, m, a] = fecha.split('/').map(Number);
  const [h, mi] = (hora || '12:00').split(':').map(Number);
  const t = Date.UTC(a < 100 ? 2000 + a : a, m - 1, d, h, mi);
  const uk = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(t));
  const desfase = (uk - new Date(t).getUTCHours() + 24) % 24;
  return new Date(t - desfase * 3600e3).toISOString();
}

export async function leerJSON(ruta, defecto) {
  let t;
  try { t = await readFile(ruta, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return defecto; throw e; }
  return JSON.parse(t); // si está corrupto, mejor fallar que borrar el historial
}

// --- Emparejar nombres de equipos entre fuentes ---
const VACIAS = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'as', 'ssc', 'rc', 'cd', 'ud', 'sv', 'vfb', 'vfl', 'tsg', 'fk', 'sk', 'club', 'de', 'the',
  'real', 'united', 'city', 'sporting', 'athletic', 'town', 'county', 'utd', '1', '04', '05', 'and', 'royal']);
const ALIAS = { 'ath madrid': 'atletico madrid', 'ath bilbao': 'athletic bilbao', 'sp lisbon': 'sporting lisbon', 'sporting cp': 'sporting lisbon',
  "nott'm forest": 'nottingham forest', 'ein frankfurt': 'eintracht frankfurt', "m'gladbach": 'monchengladbach', 'borussia monchengladbach': 'monchengladbach',
  'paris sg': 'paris saint germain', 'sociedad': 'real sociedad', 'espanol': 'espanyol', 'qpr': 'queens park rangers', 'inter milan': 'inter', 'internazionale': 'inter' };
export function fichas(nombre) {
  let n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  n = ALIAS[n] ?? n;
  return n.replace(/['’.]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
}
export function parecido(a, b) {
  const x = fichas(a), y = fichas(b);
  if (x.join(' ') === y.join(' ')) return 3;
  let s = 0;
  for (const p of x) for (const q of y) {
    const igual = p === q || (Math.min(p.length, q.length) >= 3 && (p.startsWith(q) || q.startsWith(p)));
    if (igual) s += VACIAS.has(p) || VACIAS.has(q) ? 0.25 : 1;
  }
  return s;
}
// Exige que coincidan los dos equipos y que no haya empate entre candidatos.
export function buscarPartido(p, filas) {
  const t = Date.parse(p.fecha);
  const c = filas.filter((r) => r.liga === p.liga && Math.abs(Date.parse(r.fecha) - t) < 36 * 3600e3)
    .map((r) => { const l = parecido(p.local, r.local), v = parecido(p.visitante, r.visitante); return { r, s: Math.min(l, v) > 0 ? l + v : 0 }; })
    .filter((x) => x.s >= 1).sort((a, b) => b.s - a.s);
  return c.length && (c.length === 1 || c[0].s > c[1].s) ? c[0].r : null;
}
