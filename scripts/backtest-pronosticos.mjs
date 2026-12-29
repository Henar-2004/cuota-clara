// Pronostica cada partido pasado sabiendo solo lo anterior. Ajusta con 2 temporadas y comprueba con las siguientes.
import { readFile, writeFile } from 'node:fs/promises';
import { LIGAS, csv, descargar, temporada, fechaUTC } from './comun.mjs';
import { MERCADOS, Liga, filaAPartido, lineas, probMas, acierta, destacadas } from './modelo.mjs';

const T = [4, 3, 2, 1, 0].map((n) => temporada(new Date(), n)), dir = process.argv[2]; // carpeta con CSV ya bajados (opcional)
const KS = [10, 15, 20, 25], conK = (K) => Object.fromEntries(Object.keys(MERCADOS).map((k) => [k, { K }]));
const casos = [];
for (const l of Object.keys(LIGAS)) {
  const liga = new Liga();
  const txt = await Promise.all(T.map((t) => (dir ? readFile(`${dir}/${t}_${l}.csv`, 'utf8') : descargar(`https://www.football-data.co.uk/mmz4281/${t}/${l}.csv`))));
  const ps = txt.flatMap((x, i) => (x ? csv(x) : []).filter((r) => r.Date).map((r) => { const p = filaAPartido(r, fechaUTC(r.Date, r.Time)); return p && { ...p, t: i }; }).filter(Boolean)).sort((a, b) => a.dia - b.dia);
  for (const p of ps) {
    const prev = p.t ? KS.map((K) => liga.prever(p.local, p.visitante, p.arbitro, p.dia, conK(K))) : [null];
    if (prev[0]) casos.push({ t: p.t, v: p.v, prev });
    liga.sumar(p);
  }
}
const ajuste = {};
for (const k in MERCADOS) {
  // K se elige con las líneas por equipo; luego la dispersión de cada tipo.
  const error = (j, ki, phi) => {
    let e = 0;
    for (const c of casos) if (c.t < 3) for (const lado of j ? [0, 1] : [null]) {
      const { mu } = c.prev[ki][k], m = lado === null ? mu[0] + mu[1] : mu[lado], x = lado === null ? c.v[k][0] + c.v[k][1] : c.v[k][lado];
      for (const L of MERCADOS[k][j ? 'equipo' : 'total']) { const p = probMas(m, phi, L); e -= Math.log(x > L ? p : 1 - p); }
    }
    return e;
  };
  const minimo = (xs, f) => xs.map((x) => [f(x), x]).sort((a, b) => a[0] - b[0])[0][1], PH = [1, 1.1, 1.2, 1.3, 1.4];
  const [ki, phiE] = minimo(KS.flatMap((_, i) => PH.map((p) => [i, p])), ([i, p]) => error(1, i, p));
  ajuste[k] = { K: KS[ki], phi: [minimo(PH, (p) => error(0, ki, p)), phiE] };
}
for (const c of casos) c.prev = Object.fromEntries(Object.keys(MERCADOS).map((k) => [k, c.prev[KS.indexOf(ajuste[k].K)][k]]));
console.log('Ajuste:', JSON.stringify(ajuste));
const media = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;
const test = casos.filter((c) => c.t >= 3), sel = test.flatMap((c) => destacadas(lineas(c.prev, ajuste)).map((l) => ({ ...l, ok: acierta(l, c.v) })));
const res = (z) => ({ n: z.length, dicho: media(z, (x) => x.p), real: media(z, (x) => +x.ok), liga: media(z, (x) => x.base) });
const out = { partidos: test.length, total: res(sel), porMercado: Object.fromEntries(Object.keys(MERCADOS).map((k) => [k, res(sel.filter((x) => x.k === k))])) };
console.log(out.partidos, out.total); console.table(out.porMercado);
for (const k in MERCADOS) for (const j of [0, 1]) console.log(k, j ? 'equipo' : 'total', res(sel.filter((x) => x.k === k && (x.lado !== null) === !!j)));
await writeFile(new URL('../public/fiabilidad-pronosticos.json', import.meta.url), JSON.stringify(out));
