/* Zinsrechner fürs Zinshopping. */

/**
 * Zinsen in Euro nach m Monaten.
 * Neukundenzins t.r gilt t.n Monate (0 = unbefristet) bis Höchstbetrag t.max (0 = ohne Limit),
 * darüber und danach gilt der Grundzins t.r2. Einfache Verzinsung, auf Cent gerundet.
 */
export function zinsCalc(t, cap, m) {
  cap = Math.max(0, Number(cap) || 0);
  const n = t.n || m, p = Math.min(m, n), c1 = t.max ? Math.min(cap, t.max) : cap;
  return Math.round((c1 * t.r * p + (cap - c1) * t.r2 * p + cap * t.r2 * Math.max(0, m - p)) / 12) / 100;
}
