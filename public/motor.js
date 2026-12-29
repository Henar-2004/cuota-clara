// Motor de cálculo. Lo usan la web, el actualizador y el backtest: una sola fórmula para todo.

export const REGLAS = {
  cuotaMaxima: 6,       // por encima, el azar manda demasiado y el histórico empeora
  ventajaSospechosa: 0.25, // más de esto casi siempre es un dato mal cargado
  buena: 0.01,
  error: 0.03,
};

const valida = (o) => Array.isArray(o) && o.length >= 2 && o.every((x) => Number.isFinite(x) && x > 1);

// Quita el margen de la casa (método de la potencia: corrige el sesgo favorito/sorpresa).
export function probabilidades(cuotas) {
  if (!valida(cuotas)) return null;
  const p = cuotas.map((x) => 1 / x);
  let lo = 0.3, hi = 4;
  for (let i = 0; i < 50; i++) {
    const k = (lo + hi) / 2;
    if (p.reduce((s, q) => s + q ** k, 0) > 1) lo = k; else hi = k;
  }
  const k = (lo + hi) / 2;
  return p.map((q) => q ** k);
}

// Probabilidad prudente: la MENOR de las dos referencias (consenso y mercado experto).
export function probPrudente(media, experta) {
  const a = probabilidades(media), b = probabilidades(experta);
  return a && b ? a.map((x, i) => Math.min(x, b[i])) : null;
}

export const ventaja = (prob, cuota) => prob * cuota - 1;

export function nivel(v, cuota) {
  if (!(v > 0) || v > REGLAS.ventajaSospechosa || cuota > REGLAS.cuotaMaxima) return null;
  return v >= REGLAS.error ? 'error' : v >= REGLAS.buena ? 'buena' : 'ligera';
}

// Un cuarto de Kelly con tope del 2 % del presupuesto.
export const stake = (v, cuota) => (v > 0 ? Math.min(0.02, v / (cuota - 1) / 4) : 0);

export const resultados = (p) => [...p.prob.map((prob, i) => ({ prob, precio: (c) => p.casas[c]?.[i] ?? 0 })), ...(p.extras ?? []).map((x) => ({ prob: x.prob, precio: (c) => x.casas[c] ?? 0 }))];
export const minima = (p, i) => (1 + (p.margen ?? 0)) / resultados(p)[i].prob;

// Mejor precio por resultado entre las casas elegidas. Como máximo una apuesta por partido.
export function mejores(partido, casas) {
  const p = partido.prob;
  if (!p) return [];
  // 0, 1 y 2 son local, empate y visitante; del 3 en adelante, los mercados extra (goles y ambos marcan).
  return resultados(partido).map(({ prob, precio }, i) => {
    let cuota = 0, casa = null;
    for (const c of casas) { const o = precio(c); if (o > cuota) { cuota = o; casa = c; } }
    if (!casa) return null;
    const v = ventaja(prob, cuota);
    return { i, cuota, casa, prob, minima: minima(partido, i), v, nivel: v >= (partido.margen ?? 0) ? nivel(v, cuota) : null, stake: stake(v, cuota) };
  }).filter(Boolean);
}

export function oportunidad(partido, casas) {
  return mejores(partido, casas).filter((m) => m.nivel).sort((a, b) => b.v - a.v)[0] ?? null;
}
