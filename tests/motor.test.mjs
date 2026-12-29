import test from 'node:test';
import assert from 'node:assert/strict';
import { probabilidades, probPrudente, oportunidad, nivel, stake } from '../public/motor.js';
import { fechaUTC, buscarPartido, temporada } from '../scripts/comun.mjs';
import { desdeAPI, liquidar } from '../scripts/actualizar.mjs';

test('sin margen, las probabilidades suman 1', () => {
  assert.ok(Math.abs(probabilidades([1.8, 3.6, 4.5]).reduce((a, b) => a + b) - 1) < 1e-9);
  assert.equal(probabilidades([1.8, null, 4]), null);
});
test('se usa la referencia más pesimista', () => {
  const p = probPrudente([2, 3.5, 4], [2.4, 3.5, 3]);
  assert.equal(p[0], probabilidades([2.4, 3.5, 3])[0]);
  assert.equal(p[2], probabilidades([2, 3.5, 4])[2]);
});
test('detecta una cuota alta solo en las casas elegidas', () => {
  const p = { prob: [0.5, 0.25, 0.2], casas: { A: [2.1, 3.5, 4], B: [1.9, 3.5, 4] } };
  assert.equal(oportunidad(p, ['A', 'B']).casa, 'A');
  assert.equal(oportunidad(p, ['A']).nivel, 'error');
  assert.equal(oportunidad(p, ['B']), null);
});
test('descarta datos sospechosos y cuotas enormes', () => {
  assert.equal(nivel(0.4, 3), null); assert.equal(nivel(0.05, 9), null); assert.equal(nivel(-0.01, 2), null);
  assert.equal(stake(0.2, 1.5), 0.02);
});
test('hora británica a UTC', () => {
  assert.equal(fechaUTC('29/12/2026', '19:30'), '2026-12-29T19:30:00.000Z');
  assert.equal(fechaUTC('29/08/2026', '00:30'), '2026-08-28T23:30:00.000Z');
  assert.equal(temporada(new Date('2027-01-05')), '2627');
});
const R = (local, visitante, gl = 1, gv = 0) => ({ liga: 'E0', fecha: '2026-12-29T19:30:00.000Z', local, visitante, gl, gv, cierre: null });
test('empareja nombres distintos sin confundir equipos', () => {
  const f = [R('Man City', 'Leeds'), R('Man United', "Nott'm Forest"), R('Tottenham', 'Brighton')];
  const b = (l, v) => buscarPartido({ liga: 'E0', fecha: '2026-12-29T19:30:00.000Z', local: l, visitante: v }, f)?.local;
  assert.equal(b('Manchester United', 'Nottingham Forest'), 'Man United');
  assert.equal(b('Manchester City', 'Leeds United'), 'Man City');
  assert.equal(b('Tottenham Hotspur', 'Brighton and Hove Albion'), 'Tottenham');
  assert.equal(b('Arsenal', 'Chelsea'), undefined);
});
test('liquida ganadas y perdidas', () => {
  const base = { liga: 'E0', fecha: '2026-12-29T19:30:00.000Z', local: 'Hull', visitante: 'Leeds', cuota: 2 };
  const [a, b] = liquidar([{ ...base, i: 0 }, { ...base, i: 2 }], [R('Hull', 'Leeds')], Date.parse('2026-12-30'));
  assert.equal(a.resultado, 'ganada'); assert.equal(b.resultado, 'perdida'); assert.equal(a.marcador, '1-0');
});
test('lee The Odds API, ignora cuotas caducadas y no ofrece las de referencia', () => {
  const ahora = Date.parse('2026-12-29T10:00:00Z');
  const casa = (key, o, last_update = '2026-12-29T09:59:00Z') => ({ key, last_update, markets: [{ key: 'h2h', outcomes: [{ name: 'X', price: o[0] }, { name: 'Y', price: o[2] }, { name: 'Draw', price: o[1] }] }] });
  const n = [2, 3.5, 3.8];
  const [p] = desdeAPI('E0', [{ commence_time: '2026-12-29T19:30:00Z', home_team: 'X', away_team: 'Y', bookmakers: [casa('williamhill', n), casa('sport888', n), casa('betsson', n), casa('bwin_de', [2.3, 3.4, 3.6]), casa('unibet_fr', [9, 9, 9], '2026-12-28T00:00:00Z'), casa('pinnacle', [2.02, 3.6, 3.9])] }], ahora);
  assert.deepEqual(Object.keys(p.casas), ['William Hill', '888sport', 'Betsson', 'Bwin']);
  assert.equal(oportunidad(p, ['Bwin']).i, 0);
});
