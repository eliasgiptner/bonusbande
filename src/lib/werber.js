/* Werber-Prämie (Migration 0013): Wann hat die geworbene Person genug getan, und wann zahlt die Bank den Werber?
   Angaben je Aktion: refBonus (€), refWhen ('eroeffnung' | 'bedingungen' | 'praemie'), refParts (Bausteine, die die
   geworbene Person zusätzlich zu ihren eigenen erfüllen muss), refDays (Tage bis zur Auszahlung). */
import { MAX_PARTS } from "./parts.js";
import { iso } from "./util.js";

const STUFE = { eroeffnung: 1, bedingungen: 2, praemie: 3 };

/** Eigene Bausteine plus die zusätzlichen für den Werber (markiert mit w). Alte Werber-Bausteine fliegen raus. */
export function withRefParts(parts, refParts) {
  const own = (Array.isArray(parts) ? parts : []).filter((p) => !p.w);
  const extra = (Array.isArray(refParts) ? refParts : []).map((p) => Object.assign({}, p, { w: true }));
  return own.concat(extra).slice(0, MAX_PARTS);
}

/** Hat die geworbene Person alles für die Werber-Prämie erfüllt? (a = ihre Aktion, o = Aktion aus dem Pool) */
export function refMet(a, o) {
  const need = o && STUFE[o.refWhen];
  if (!a || !need || (Number(a.stage) || 0) < need) return false;
  return (a.parts || []).every((p, i) => !p.w || (Number((a.pd || [])[i]) || 0) >= p.n);
}

/** Tag, an dem die Werber-Prämie da sein sollte: einen Tag nach ref_ok_at + ref_days (zur Sicherheit). "" = unbekannt */
export function refDue(refOk, refDays) {
  if (!refOk || refDays === "" || refDays === null || refDays === undefined || isNaN(Number(refDays))) return "";
  const d = new Date(refOk + "T00:00:00");
  d.setDate(d.getDate() + Number(refDays) + 1);
  return iso(d);
}

export const REF_WHEN = { eroeffnung: "nach der Eröffnung", bedingungen: "wenn die Bedingungen erfüllt sind", praemie: "wenn die Prämie da ist" };
