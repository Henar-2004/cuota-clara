// Prueba la misma regla de la app con temporadas pasadas y guarda el resultado que se ve en "Cómo funciona".
import { writeFile } from 'node:fs/promises';
import { LIGAS, CASAS_CSV, csv, trio, descargar, temporada } from './comun.mjs';
import { probabilidades, probPrudente, oportunidad, REGLAS } from '../public/motor.js';

const temporadas = [4, 3, 2, 1, 0].map((n) => temporada(new Date(), n));
const textos = [];
for (const t of temporadas) textos.push(...await Promise.all(Object.keys(LIGAS).map((l) => descargar(`https://www.football-data.co.uk/mmz4281/${t}/${l}.csv`))));
const partidos = textos.flatMap((t) => (t ? csv(t) : [])).filter((r) => 'HDA'.includes(r.FTR) && r.FTR).map((r) => {
  const casas = {};
  for (const [k, n] of Object.entries(CASAS_CSV)) { const o = trio(r, k); if (o) casas[n] = o; }
  return { casas, media: probabilidades(trio(r, 'Avg')), prob: probPrudente(trio(r, 'Avg'), trio(r, 'PS') ?? trio(r, 'BFE')), gana: 'HDA'.indexOf(r.FTR) };
}).filter((p) => p.prob);

function resumen(g) {
  const n = g.length, roi = g.reduce((s, x) => s + x, 0) / n;
  return { n, roi, error: Math.sqrt(g.reduce((s, x) => s + (x - roi) ** 2, 0) / n / n) };
}
const jugar = (casas) => resumen(partidos.flatMap((p) => { const o = oportunidad(p, casas); return o ? [o.i === p.gana ? o.cuota - 1 : -1] : []; }));
const azar = resumen(partidos.flatMap((p) => (p.casas.Bet365 ?? []).flatMap((c, i) => (c <= REGLAS.cuotaMaxima ? [i === p.gana ? c - 1 : -1] : []))));
// Regla de las cuotas diarias: solo consenso de casas, con un 1 % de ventaja mínima.
const diaria = resumen(partidos.flatMap((p) => { const o = p.media && oportunidad({ casas: p.casas, prob: p.media, margen: 0.01 }, ['Bet365']); return o ? [o.i === p.gana ? o.cuota - 1 : -1] : []; }));
const out = { diaria, temporadas: temporadas.length, partidos: partidos.length, todas: jugar(Object.values(CASAS_CSV)), bet365: jugar(['Bet365']), azar };
await writeFile(new URL('../public/fiabilidad.json', import.meta.url), JSON.stringify(out));
console.log(out);
