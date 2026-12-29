// Pronósticos de tarjetas, córners, remates a puerta y goles a partir de lo que hace y recibe cada equipo.
export const MERCADOS = {
  am: { col: ['HY', 'AY'], vida: 180, total: [2.5, 3.5, 4.5, 5.5], equipo: [1.5, 2.5] },
  co: { col: ['HC', 'AC'], vida: 180, total: [8.5, 9.5, 10.5, 11.5], equipo: [3.5, 4.5, 5.5, 6.5] },
  tp: { col: ['HST', 'AST'], vida: 180, total: [7.5, 8.5, 9.5], equipo: [2.5, 3.5, 4.5, 5.5] },
  go: { col: ['FTHG', 'FTAG'], vida: 365, total: [1.5, 2.5, 3.5], equipo: [0.5, 1.5] },
};
// phi: dispersión [total, equipo]. K: cuántos partidos «de media de liga» se suman a cada equipo por prudencia.
// Ajustados con 2023-24 y 2024-25 en scripts/backtest-pronosticos.mjs; se comprueban con temporadas posteriores.
export const AJUSTE = {"am":{"K":20,"phi":[1.1,1]},"co":{"K":10,"phi":[1.4,1.4]},"tp":{"K":10,"phi":[1.3,1.1]},"go":{"K":10,"phi":[1,1]}};
export const SEGURIDAD = 1.05; // la cuota mínima exige un 5 % extra por posibles errores del modelo
const KARB = 60;
// Fuera los totales de goles, córners y remates: en la comprobación prometían más de lo que acertaban.
export const EXCLUIDOS = new Set(['go-total', 'co-total', 'tp-total']);

// P(X <= k) con media mu y varianza phi*mu
export function hasta(mu, phi, k) {
  const pois = phi <= 1.001, r = pois ? 0 : mu / (phi - 1), q = 1 - 1 / phi;
  let p = pois ? Math.exp(-mu) : phi ** -r, c = 0;
  for (let i = 0; i <= k; i++) { c += p; p *= pois ? mu / (i + 1) : ((r + i) / (i + 1)) * q; }
  return Math.min(1, c);
}
export const probMas = (mu, phi, linea) => 1 - hasta(mu, phi, Math.floor(linea));

// Estado de una liga: se le van pasando partidos en orden y solo conoce el pasado.
export class Liga {
  constructor() { this.eq = {}; this.arb = {}; this.m = Object.fromEntries(Object.keys(MERCADOS).map((k) => [k, { h: 0, a: 0, w: 0 }])); this.dia = 0; }
  equipo(n, dia) {
    const t = this.eq[n] ??= { n: 0, dia, v: Object.fromEntries(Object.keys(MERCADOS).map((k) => [k, [0, 0, 0, 0, 0]])) };
    for (const k in MERCADOS) { const z = 0.5 ** ((dia - t.dia) / MERCADOS[k].vida); t.v[k] = t.v[k].map((x) => x * z); }
    t.dia = dia; return t;
  }
  // Media esperada de cada equipo por mercado, o null si hay pocos datos.
  prever(local, visitante, arbitro, dia, ajuste = AJUSTE) {
    if (!this.eq[local] || !this.eq[visitante] || this.m.am.w < 40) return null;
    const h = this.equipo(local, dia), a = this.equipo(visitante, dia), out = {};
    if (h.n < 5 || a.n < 5) return null;
    for (const k in MERCADOS) {
      const m = this.m[k], bh = m.h / m.w, ba = m.a / m.w, c = (ajuste[k].K * (bh + ba)) / 2;
      const r = (x, y) => (x + c) / (y + c), H = h.v[k], A = a.v[k];
      const arb = k === 'am' && arbitro && this.arb[arbitro] ? (this.arb[arbitro][0] + KARB * (bh + ba)) / (this.arb[arbitro][1] + KARB * (bh + ba)) : 1;
      out[k] = { mu: [bh * r(H[0], H[1]) * r(A[2], A[3]) * arb, ba * r(A[0], A[1]) * r(H[2], H[3]) * arb], liga: [bh, ba],
        medias: [H[0] / H[4], H[2] / H[4], A[0] / A[4], A[2] / A[4]] }; // a favor / en contra de local y visitante
    }
    return out;
  }
  sumar(p) {
    const f = 0.5 ** ((p.dia - this.dia) / 365); this.dia = p.dia;
    const h = this.equipo(p.local, p.dia), a = this.equipo(p.visitante, p.dia), pre = p.arbitro ? this.prever(p.local, p.visitante, null, p.dia) : null;
    for (const k in MERCADOS) {
      const m = this.m[k], [x, y] = p.v[k]; m.h = m.h * f + x; m.a = m.a * f + y; m.w = m.w * f + 1;
      const bh = m.h / m.w, ba = m.a / m.w, H = h.v[k], A = a.v[k];
      H[0] += x; H[1] += bh; H[2] += y; H[3] += ba; H[4]++; A[0] += y; A[1] += ba; A[2] += x; A[3] += bh; A[4]++;
    }
    h.n++; a.n++;
    if (pre) { const r = this.arb[p.arbitro] ??= [0, 0]; r[0] += p.v.am[0] + p.v.am[1]; r[1] += pre.am.mu[0] + pre.am.mu[1]; }
  }
}

// Todas las líneas de un partido. lado: null = total, 0 = local, 1 = visitante.
export function lineas(prev, ajuste = AJUSTE) {
  const out = [];
  for (const k in MERCADOS) for (const lado of [null, 0, 1]) {
    if (lado === null && EXCLUIDOS.has(`${k}-total`)) continue;
    const j = lado === null ? 0 : 1, { mu, liga } = prev[k], phi = ajuste[k].phi[j];
    const m = lado === null ? mu[0] + mu[1] : mu[lado], b = lado === null ? liga[0] + liga[1] : liga[lado];
    for (const linea of MERCADOS[k][j ? 'equipo' : 'total']) {
      const base = probMas(b, phi, linea), p = probMas(m, phi, linea);
      out.push({ k, lado, linea, mas: true, p, base }, { k, lado, linea, mas: false, p: 1 - p, base: 1 - base });
    }
  }
  return out;
}
export const acierta = (l, v) => { const x = l.lado === null ? v[l.k][0] + v[l.k][1] : v[l.k][l.lado]; return l.mas ? x > l.linea : x < l.linea; };

// Lo más destacado: una por mercado, ni tan segura que no pague ni tan difícil que sea lotería.
export function destacadas(ls, min = 0.05) {
  const mejor = {};
  for (const l of ls) if (l.p >= 0.55 && l.p <= 0.8 && l.p - l.base >= min && !(mejor[l.k]?.p - mejor[l.k]?.base >= l.p - l.base)) mejor[l.k] = l;
  return Object.values(mejor).sort((a, b) => b.p - b.base - (a.p - a.base));
}

export function filaAPartido(r, fecha) {
  const v = {};
  for (const [k, { col }] of Object.entries(MERCADOS)) { if (col.some((c) => !/^\d+$/.test(r[c] ?? ''))) return null; v[k] = col.map((c) => Number(r[c])); }
  return { liga: r.Div, fecha, dia: Math.floor(Date.parse(fecha) / 864e5), local: r.HomeTeam, visitante: r.AwayTeam, arbitro: r.Referee?.trim() || null, v };
}
