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

/* Ist die Werber-Prämie da? Prämio fragt am Tag refDue, und solange niemand „ist da“ sagt,
   noch zweimal: jeweils drei Tage nach dem letzten „noch nicht“. ask = {n: so oft „noch nicht“, last: Datum}.
   Gleiche Regel wie push_due_reminders (Migration 0016). */
export const WP_ASKS = 3;
export function wpAskDate(due, ask) {
  if (!due) return "";
  const n = Math.max(0, Number(ask && ask.n) || 0);
  if (n >= WP_ASKS) return "";
  if (!n || !ask.last) return due;
  const d = new Date(ask.last + "T00:00:00");
  d.setDate(d.getDate() + 3);
  const nx = iso(d);
  return nx > due ? nx : due;
}

export const REF_WHEN = { eroeffnung: "nach der Eröffnung", bedingungen: "wenn die Bedingungen erfüllt sind", praemie: "wenn die Prämie da ist" };

/* ---------- Werben pausieren vor der Kündigung (Migration 0014) ----------
   Wer über mich eröffnet, braucht Zeit: eröffnen, Bedingungen erfüllen, dann zahlt die Bank mich aus.
   Kündige ich vorher, bekomme ich nichts. Darum nimmt die App meinen Link so viele Tage vor „Kündigen ab“
   aus der Auswahl. */
const known = (v) => v !== "" && v !== null && v !== undefined && !isNaN(Number(v));
/** Tage, die eine geworbene Person bis zur Werber-Prämie braucht (größter Wert der Aktionen dieser Bank). */
export function pauseLead(offers) {
  const one = (o) => {
    const cond = o.refWhen === "eroeffnung" ? 0 : (known(o.condM) && Number(o.condM) > 0 ? Number(o.condM) : 3) * 30;
    return 14 + cond + (known(o.refDays) ? Number(o.refDays) : 56);
  };
  const l = (offers || []).filter(Boolean).map(one);
  return l.length ? Math.max(...l) : one({});
}
function minusDays(d, n) { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() - n); return iso(x); }
/** Ab wann mein Werben für diese Bank pausiert ("" = gar nicht).
    items: meine Aktionen dieser Bank, lead: pauseLead(...).
    Läuft ein Konto noch: „Kündigen ab“ minus lead, außer ich behalte es (keep) oder kenne das Datum nicht.
    Ist alles gekündigt: ab dem Kündigungstag. */
export function pauseDate(items, lead) {
  const opened = (items || []).filter((a) => (Number(a.stage) || 0) >= 1);
  const live = opened.filter((a) => a.stage < 4);
  if (live.length) {
    if (live.some((a) => a.keep || !a.cancel)) return "";
    return live.map((a) => minusDays(a.cancel, lead)).sort().pop();
  }
  const gone = opened.map((a) => a.cancelled || a.cancel).filter(Boolean).sort();
  return gone.length ? gone.pop() : "";
}
/** Werbungen, deren Werber-Prämie noch aussteht (für den Hinweis beim Kündigen). got(x): schon erhalten? */
export function openReferrals(referrals, bankKeyOf, bank, got, today) {
  const k = bankKeyOf(bank), yearAgo = minusDays(today, 365);
  return (referrals || []).filter((x) => bankKeyOf(x.bank) === k && !got(x) && (x.opened || x.at || "") >= yearAgo);
}
