import test from 'node:test';
import assert from 'node:assert/strict';
import { grupo, aPartidos, LigaJ, apuestasJugador, comprobarJugadores } from '../scripts/jugadores.mjs';

test('agrupa puestos', () => assert.deepEqual(['G', 'CD-L', 'LB', 'CF-R', 'RCF', 'AM-L', 'CM', 'SUB'].map(grupo), ['G', 'D', 'D', 'F', 'F', 'A', 'M', 'M']));
test('saca marcador y titulares, y descarta partidos incompletos', () => {
  const f = (side, i, x = {}) => ({ date: '2026-09-01', home: 'A', away: 'B', side, player_id: side + i, name: side + i, position: 'CF', starter: '1', shots: '2', sot: '1', goals: '0', own_goals: '0', ...x });
  const filas = [...Array(11)].flatMap((_, i) => [f('H', i, i ? {} : { goals: '2' }), f('A', i, i ? {} : { own_goals: '1' })]);
  const [p] = aPartidos(filas);
  assert.deepEqual(p.goles, [3, 0]); assert.equal(p.tit[0].length, 11); assert.equal(p.tot[1].re, 22);
  assert.equal(aPartidos(filas.slice(1)).length, 0);
});
test('propone al rematador habitual y no al que ya no juega', () => {
  const L = new LigaJ(), t = (e, re, extra) => [...Array(10)].map((_, i) => ({ id: e + i, n: e + i, g: 'M', re: 1, rp: 0 })).concat([{ id: extra, n: extra, g: 'F', re, rp: 1 }]);
  for (let d = 0; d < 30; d++) L.sumar({ dia: d, eq: ['A', 'B'], goles: [0, 0], tit: [t('A', d % 2 ? 3 : 4, d < 20 ? 'viejo' : 'crack'), t('B', 1, 'b')], tot: [{ re: 14, rp: 1 }, { re: 11, rp: 1 }] });
  const a = apuestasJugador(L, 'A', 'B', 0);
  assert.ok(a.some((x) => x.id === 'crack' && x.k === 're' && x.linea >= 1.5)); assert.ok(!a.some((x) => x.id === 'viejo'));
});
test('comprueba aciertos y anula si no fue titular', () => {
  const m = { liga: 'SP1', fecha: '2027-01-02T20:00:00.000Z', local: 'E', visitante: 'B', jugadores: ['x', 'y'].map((id) => ({ id, jugador: id, k: 're', lado: 1, linea: 1.5, mas: true, p: 0.7, min: 1.5 })) };
  const l = comprobarJugadores([], [m], [], Date.parse('2027-01-02T10:00:00Z')); assert.equal(l.length, 2);
  comprobarJugadores(l, [m], [{ ...m, tit: [[], [{ id: 'x', re: 2, rp: 0 }]] }], Date.parse('2027-01-03T10:00:00Z'));
  assert.equal(l.length, 2); assert.equal(l[0].ok, true); assert.equal(l[1].ok, null);
});
