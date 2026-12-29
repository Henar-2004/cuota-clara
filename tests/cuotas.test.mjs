import test from 'node:test';
import assert from 'node:assert/strict';
import { consenso, leerCuotas } from '../scripts/cuotas.mjs';
import { liquidar } from '../scripts/actualizar.mjs';
import { oportunidad, minima, probabilidades } from '../public/motor.js';

const casas = { a: [2, 3.5, 4], b: [2.02, 3.4, 4], c: [1.98, 3.5, 4.1], d: [2, 3.6, 3.9], e: [2.04, 3.4, 3.9] };
test('consenso sin Bet365 y sin contar copias', () => {
  assert.deepEqual(consenso({ ...casas, bet365: [9, 9, 9] }, 'bet365'), consenso(casas, 'bet365'));
  assert.equal(consenso({ a: casas.a, b: casas.a, c: casas.a, d: casas.a, e: casas.a }, 'bet365'), null);
  assert.ok(Math.abs(probabilidades([1.9, 1.9])[0] - 0.5) < 1e-9);
});
const ahora = Date.parse('2027-01-02T10:00:00Z');
const fx = [{ match_id: 'm', kickoff_utc: '2027-01-02T20:00:00Z', update_utc: '2027-01-02T06:40:00Z', home: 'E', away: 'B' }];
const filas = (mk, line, sels, o) => Object.entries(o).flatMap(([bookmaker, v]) => v.map((odds, i) => ({ match_id: 'm', bookmaker, market: mk, scope: 'full_time', line, selection: sels[i], odds: String(odds) })));
const g = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k, i) => [k, [1.9 + i / 100, 1.9 - i / 100]]));
const mk = [...filas('home_draw_away', '', ['home', 'draw', 'away'], { ...casas, bet365: [1.9, 3.4, 3.8] }), ...filas('over_under', '2.5', ['over', 'under'], { ...g, bet365: [2.1, 1.7] })];
test('encuentra una cuota alta de goles en Bet365 y la liquida', () => {
  const [p] = leerCuotas('E0', fx, mk, () => null, ahora), o = oportunidad(p, ['Bet365']);
  assert.equal(o.i, 3); assert.equal(o.cuota, 2.1); assert.equal(p.extras[0].linea, 2.5);
  const h = (gl, gv) => liquidar([{ liga: 'E0', fecha: p.fecha, local: 'Hull', visitante: 'Leeds', i: 3, extra: p.extras[0], cuota: 2.1 }], [{ liga: 'E0', fecha: p.fecha, local: 'Hull', visitante: 'Leeds', gl, gv }], ahora + 2e8)[0].resultado;
  assert.equal(h(2, 1), 'ganada'); assert.equal(h(2, 0), 'perdida');
});
test('exige el margen y descarta cuotas viejas', () => {
  const p = { prob: [0.5, 0.25, 0.25], casas: { Bet365: [2.01, 3, 3] }, margen: 0.01 };
  assert.equal(oportunidad(p, ['Bet365']), null); assert.equal(minima(p, 0), 2.02);
  assert.ok(oportunidad({ ...p, casas: { Bet365: [2.03, 3, 3] } }, ['Bet365']));
  assert.equal(leerCuotas('E0', fx, mk, () => null, ahora + 3 * 864e5).length, 0);
});
