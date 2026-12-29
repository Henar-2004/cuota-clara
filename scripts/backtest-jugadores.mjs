// Ajusta con la primera parte de la temporada y comprueba con la segunda, sabiendo solo lo anterior a cada partido.
import { readFile, writeFile } from 'node:fs/promises';
import { csv } from './comun.mjs';
import { probMas } from './modelo.mjs';
import { CARPETA, TIPOS, LigaJ, aPartidos, leerJugadores } from './jugadores.mjs';

const dir = process.argv[2], corte = Date.parse(process.argv[3] ?? '2026-11-15') / 864e5, datos = {};
if (dir) for (const [l, c] of Object.entries(CARPETA)) datos[l] = aPartidos(csv(await readFile(`${dir}/p_${c}.csv`, 'utf8'))); else Object.assign(datos, await leerJugadores([]));
console.log(Object.entries(datos).map(([l, p]) => `${l}:${p.length}`).join(' '));
const casos = [], KS = [2, 4, 6, 9, 13], KR = [5, 10, 20, 1e6], comb = KS.flatMap((K) => KR.map((R) => ({ K, KR: R })));
for (const ps of Object.values(datos)) {
  const L = new LigaJ();
  for (const p of ps) {
    for (const k of [0, 1]) { const hab = new Set(L.habituales(p.eq[k]).map(([id]) => id)); for (const x of p.tit[k]) if (hab.has(x.id)) for (const t in TIPOS) {
      const mus = comb.map((c) => L.prever(x.id, p.eq[1 - k], k, t, { [t]: c })); if (mus[0] !== null) casos.push({ t, x: x[t], mus, test: p.dia >= corte, g: x.g, base: L.g[x.g][t] / L.g[x.g].n }); } }
    L.sumar(p);
  }
}
const out = {}, ajuste = {};
for (const t in TIPOS) {
  const err = (z, f, phi) => { let e = 0; for (const c of z) for (const L of TIPOS[t].lineas) { const p = Math.min(0.9999, Math.max(1e-4, probMas(f(c), phi, L))); e -= Math.log(c.x > L ? p : 1 - p); } return e / z.length; };
  const tr = casos.filter((c) => c.t === t && !c.test), te = casos.filter((c) => c.t === t && c.test);
  let best = [Infinity]; comb.forEach((c, i) => { for (const phi of [1, 1.1, 1.2, 1.3, 1.4]) { const e = err(tr, (x) => x.mus[i], phi); if (e < best[0]) best = [e, i, phi]; } });
  const [, i, phi] = best; ajuste[t] = { ...comb[i], phi };
  console.log(t, ajuste[t], 'ajuste', tr.length, 'prueba', te.length, 'error', err(te, (x) => x.mus[i], phi).toFixed(4), 'solo por puesto', err(te, (x) => x.base, phi).toFixed(4));
  const sel = te.flatMap((c) => TIPOS[t].lineas.map((L) => ({ L, p: probMas(c.mus[i], phi, L), ok: c.x > L })).filter((x) => x.p >= 0.5 && x.p <= 0.85));
  const r = (z) => ({ n: z.length, dicho: z.reduce((s, x) => s + x.p, 0) / z.length, real: z.filter((x) => x.ok).length / z.length });
  out[t] = r(sel); console.log('  total', out[t]);
  for (let b = 50; b < 85; b += 5) console.log('  ', b, r(sel.filter((x) => x.p >= b / 100 && x.p < b / 100 + 0.05)));
  for (const L of TIPOS[t].lineas) console.log('   linea', L, r(sel.filter((x) => x.L === L)));
}
console.log('Ajuste:', JSON.stringify(ajuste));
await writeFile(new URL('../public/fiabilidad-jugadores.json', import.meta.url), JSON.stringify({ porMercado: out }));
