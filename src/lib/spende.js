/* Freiwillige Unterstützung für Prämio nach einer erhaltenen Prämie: 1 % der Prämie. */
export const SPENDE_ANTEIL = 0.01;
export const PAYPAL_ME = "https://www.paypal.me/EliasGiptner";
export const SPENDE_IBAN = "DE23 5001 0517 5460 9240 17";

/** 1 % der Prämie in Euro, auf Cent gerundet (0 bei fehlender oder unsinniger Prämie) */
export function spendeBetrag(praemie) {
  const p = Number(praemie);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.round(p * SPENDE_ANTEIL * 100) / 100;
}

/** PayPal.me-Link mit Betrag, z. B. https://www.paypal.me/EliasGiptner/7.50EUR */
export function paypalLink(betrag) {
  const b = Number(betrag);
  return b > 0 ? PAYPAL_ME + "/" + b.toFixed(2) + "EUR" : PAYPAL_ME;
}
