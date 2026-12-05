/* Freiwillige Unterstützung für Prämio nach einer erhaltenen Prämie: 1 % der Prämie.
   Je Aktion merkt sich die App in a.sp, ob nach der Prämie gespendet wurde ("ja") oder nicht ("nein").
   Kommen ohne Spende mindestens SPENDE_AB € Prämien zusammen, fragt sie alle 6 Monate noch einmal. */
import { addM, iso } from "./util.js";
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

export const SPENDE_AB = 400;

/** Aktionen mit erhaltener Prämie, bei denen nicht gespendet wurde */
export function offeneSpenden(items) {
  const l = (Array.isArray(items) ? items : []).filter((a) => a && a.stage >= 3 && a.sp === "nein" && Number(a.amount) > 0);
  const sum = l.reduce((n, a) => n + Number(a.amount), 0);
  return { items: l, n: l.length, sum, betrag: spendeBetrag(sum) };
}

/** Halbjährliche Erinnerung fällig? Ab SPENDE_AB € offenen Prämien, 6 Monate nach der letzten
    Erinnerung (bzw. nach der ersten Prämie ohne Spende). Gibt offeneSpenden() zurück oder null. */
export function spendeFaellig(items, lastAsk, today) {
  const o = offeneSpenden(items);
  if (o.sum < SPENDE_AB) return null;
  const base = lastAsk || o.items.map((a) => a.recv).filter(Boolean).sort()[0];
  if (!base || today < iso(addM(base, 6))) return null;
  return o;
}
