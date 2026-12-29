import test from 'node:test';
import assert from 'node:assert/strict';
import { hasta, probMas, acierta, destacadas, Liga, lineas } from '../scripts/modelo.mjs';
import { traducir, comprobar } from '../scripts/pronosticos.mjs';

test('distribuciones correctas', () => {
  assert.ok(Math.abs(hasta(2, 1, 0) - Math.exp(-2)) < 1e-12);
  assert.ok(Math.abs(hasta(5, 1.4, 80) - 1) < 1e-9);
  assert.ok(probMas(5, 1.1, 2.5) > probMas(3, 1.1, 2.5));
});
test('más/menos se comprueba bien', () => {
  const v = { am: [2, 1], co: [5, 3], tp: [4, 4], go: [1, 0] };
  assert.equal(acierta({ k: 'am', lado: null, linea: 2.5, mas: true }, v), true);
  assert.equal(acierta({ k: 'co', lado: 1, linea: 3.5, mas: true }, v), false);
  assert.equal(acierta({ k: 'go', lado: 1, linea: 0.5, mas: false }, v), true);
});
test('un equipo tarjetero sube la previsión y solo se usa el pasado', () => {
  const l = new Liga(), eq = ['A', 'B', 'C', 'D', 'E', 'F'];
  let d = 0;
  for (let r = 0; r < 8; r++) for (const h of eq) for (const a of eq) if (h !== a) l.sumar({ dia: d++ / 3 | 0, local: h, visitante: a, arbitro: null, v: { am: [h === 'A' ? 5 : 2, a === 'A' ? 5 : 2], co: [5, 4], tp: [4, 3], go: [1, 1] } });
  const p = l.prever('A', 'B', null, d / 3 | 0), q = l.prever('C', 'B', null, d / 3 | 0);
  assert.ok(p.am.mu[0] > q.am.mu[0] + 1);
  assert.ok(destacadas(lineas(p)).some((x) => x.k === 'am'));
  assert.equal(l.prever('A', 'Nuevo', null, d), null);
});
test('une nombres por resultados aunque no se parezcan', () => {
  const r = [], c = [];
  [[2, 1], [0, 3], [4, 4]].forEach(([gl, gv], i) => { const fecha = `2026-09-0${i + 1}T18:00:00.000Z`; r.push({ liga: 'E0', fecha, local: 'Tottenham', visitante: 'X' + i, gl, gv }); c.push({ liga: 'E0', fecha, local: 'Spurs', visitante: 'Y' + i, gl, gv }); });
  assert.equal(traducir(c, r)('E0', 'Spurs'), 'Tottenham');
});
test('apunta una vez y comprueba el resultado', () => {
  const p = { liga: 'SP1', fecha: '2027-01-02T20:00:00.000Z', local: 'Espanol', visitante: 'Barcelona', destacadas: [{ k: 'am', lado: null, linea: 2.5, mas: true, p: 0.8, base: 0.7, min: 1.32 }] };
  const antes = Date.parse('2027-01-02T10:00:00Z');
  const l = comprobar(comprobar([], [p], [], antes), [p], [], antes);
  assert.equal(l.length, 1); assert.equal(l[0].ok, undefined);
  comprobar(l, [], [{ ...p, v: { am: [3, 2] } }], Date.parse('2027-01-03T10:00:00Z'));
  assert.equal(l[0].ok, true); assert.equal(l[0].real, 5);
});
