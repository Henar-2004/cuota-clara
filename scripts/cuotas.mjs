// Cuotas diarias de open-matchday: Bet365 y unas 20 casas. La cuota justa sale del consenso de las DEMÁS casas.
import { LIGAS, csv, descargar, temporada } from './comun.mjs';
import { CARPETA } from './jugadores.mjs';
import { probabilidades } from '../public/motor.js';

const BASE = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data';
const VISIBLES = { bet365: 'Bet365', 'William Hill': 'William Hill', Betfair: 'Betfair' };
const LINEAS = [1.5, 2.5, 3.5];
export const MARGEN = 0.01; // sin mercado experto se exige un 1 % de ventaja como mínimo
const MIN_CASAS = 5;

// En mercados de dos opciones, el reparto de la comisión cambia mucho el resultado en cuotas bajas
// (+1,5 goles a 1,10): se calcula de dos formas y vale la peor para cada opción.
function prudente(o) {
  const p = probabilidades(o); if (!p || o.length > 2) return p;
  const s = o.reduce((a, x) => a + 1 / x, 0);
  return p.map((x, i) => Math.min(x, 1 / o[i] / s));
}

// Media sin comisión de precios distintos (muchas marcas copian a otra: solo cuentan una vez).
export function consenso(porCasa, menos) {
  const v = [...new Map(Object.entries(porCasa).filter(([c]) => c !== menos).map(([, o]) => [o.join('|'), o])).values()].map(prudente).filter(Boolean);
  if (v.length < MIN_CASAS) return null;
  return v[0].map((_, i) => { const s = v.map((p) => p[i]).sort((a, b) => a - b), n = s.length, mediana = (s[(n - 1) >> 1] + s[n >> 1]) / 2; return Math.min(mediana, s.reduce((a, b) => a + b, 0) / n); });
}

export function leerCuotas(liga, fixtures, mercados, tr, ahora = Date.now()) {
  const porPartido = {};
  for (const m of mercados) {
    if (m.scope !== 'full_time') continue;
    const o = Number(m.odds); if (!(o > 1)) continue;
    let clave, sel;
    if (m.market === 'home_draw_away') { clave = '1x2'; sel = ['home', 'draw', 'away'].indexOf(m.selection); }
    else if (m.market === 'over_under' && LINEAS.includes(Number(m.line))) { clave = `ou${Number(m.line)}`; sel = ['over', 'under'].indexOf(m.selection); }
    else if (m.market === 'both_teams_to_score') { clave = 'am'; sel = ['yes', 'no'].indexOf(m.selection); }
    else continue;
    if (sel < 0) continue;
    (((porPartido[m.match_id] ??= {})[clave] ??= {})[m.bookmaker] ??= [])[sel] = o;
  }
  return fixtures.flatMap((f) => {
    const recogida = Date.parse(f.update_utc);
    if (!(ahora - recogida < 36 * 3600e3)) return [];
    const mk = porPartido[f.match_id], limpio = (k, n) => Object.fromEntries(Object.entries(mk?.[k] ?? {}).filter(([, o]) => Array.from({ length: n }, (_, i) => o[i]).every((x) => x > 1)));
    const uno = limpio('1x2', 3), prob = consenso(uno, 'bet365');
    if (!prob || !uno.bet365) return [];
    const ver = (o, i) => Object.fromEntries(Object.entries(VISIBLES).filter(([k]) => o[k]).map(([k, n]) => [n, i === undefined ? o[k] : o[k][i]]));
    const extras = [...LINEAS.map((l) => ['ou', l]), ['am', null]].flatMap(([t, linea]) => {
      const o = limpio(t === 'ou' ? `ou${linea}` : 'am', 2), p = consenso(o, 'bet365');
      return p && o.bet365 ? [true, false].map((si, i) => ({ t, linea, si, prob: +p[i].toFixed(5), casas: ver(o, i) })) : [];
    });
    return [{ liga, fecha: new Date(f.kickoff_utc).toISOString(), local: tr(liga, f.home) ?? f.home, visitante: tr(liga, f.away) ?? f.away, casas: ver(uno), prob, extras, margen: MARGEN, recogida: new Date(recogida).toISOString() }];
  });
}

export async function descargarCuotas(avisos) {
  const t = temporada(), out = {};
  await Promise.all(Object.entries(CARPETA).map(async ([l, c]) => {
    try {
      const f = await descargar(`${BASE}/${c}/odds_fixtures_${t}.csv`); // no existe si la liga está parada
      if (!f) return;
      const m = await descargar(`${BASE}/${c}/odds_markets_${t}.csv`);
      if (m) out[l] = [csv(f), csv(m)];
    } catch { avisos.push(`${LIGAS[l].nombre}: no se pudieron leer las cuotas de hoy.`); }
  }));
  return out;
}
