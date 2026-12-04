/* Kleine, reine Hilfsfunktionen ohne Zugriff auf DOM oder App-Zustand. */
import { bankKey } from "./banks.js";

/** Datum als "JJJJ-MM-TT" in lokaler Zeit. */
export function iso(d) {
  const m = d.getMonth() + 1, x = d.getDate();
  return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (x < 10 ? "0" : "") + x;
}

/** HTML-Sonderzeichen maskieren. Alles, was Nutzer oder Server liefern, muss hier durch. */
export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Nur echte Farbwerte (#rgb / #rrggbb) durchlassen, sonst Grau. Schützt style-Attribute. */
export function color(c) {
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || "")) ? c : "#64748b";
}

/** Nur Bild-Data-URLs oder https-Bilder als Profilbild zulassen. */
export function imgSrc(u) {
  u = String(u || "");
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(u)) return u;
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
  return "";
}

export function fmt(s) {
  if (!s) return "";
  const d = new Date(s + "T00:00:00");
  if (isNaN(d)) return "";
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function eur(n) { return Number(n || 0).toLocaleString("de-DE") + " €"; }
export function eur2(n) {
  return Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}
export function pct(x) {
  return Number(x || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " %";
}

/** Monate zu einem ISO-Datum addieren. Am Monatsende wird auf den letzten Tag gekappt (31.01. + 1 = 28./29.02.). */
export function addM(s, m) {
  const d = new Date(s + "T00:00:00"), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + m);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d;
}

/** Zahl aus Eingabe lesen, Komma oder Punkt als Dezimaltrenner. Ungültiges wird 0. */
export function num(v) {
  const n = Number(String(v == null ? "" : v).trim().replace(",", "."));
  return isFinite(n) ? n : 0;
}

/** Gleiche Bank? Erkennt auch andere Schreibweisen ("Post Bank" = "Postbank AG"), siehe banks.js. */
export function same(a, b) {
  return bankKey(a) === bankKey(b);
}

/** Nur http(s)-Links zulassen. */
export function safe(u) {
  u = String(u || "").trim();
  return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
}

/** Tage von heute bis x (beide ISO). Negativ = vergangen. */
export function dd(x, today) {
  return Math.round((new Date(x + "T00:00:00") - new Date(today + "T00:00:00")) / 864e5);
}

/** Alter in Jahren am Stichtag (ISO), oder null ohne Geburtsdatum. */
export function age(b, today) {
  if (!b) return null;
  const d = new Date(b + "T00:00:00"), n = today ? new Date(today + "T00:00:00") : new Date();
  if (isNaN(d)) return null;
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

/** Bis wann man das Konto eröffnen sollte: Ende der Aktion minus Puffer (Standard 2 Tage),
    damit Antrag, Identifizierung oder ein Fehler nicht am letzten Tag scheitern.
    Nie vor heute; ohne Enddatum oder bei abgelaufener Aktion leer. */
export function openBy(until, today, buffer = 2) {
  until = String(until || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < today) return "";
  const d = new Date(until + "T00:00:00");
  d.setDate(d.getDate() - buffer);
  const x = iso(d);
  return x < today ? today : x;
}

/* ---------- Fristen nach jedem Schritt ----------
   o = Fristen der Aktion aus der Aktionsliste ({condM, condUntil, payM, payDate, keepM}; leer = unbekannt),
   opened = Tag der Kontoeröffnung, today = heute. Jede Funktion liefert {d: "JJJJ-MM-TT", est: true/false};
   est heißt geschätzt, weil die Bedingungen dazu nichts Genaues sagen. */
const known = (v) => v !== null && v !== undefined && v !== "";
const day = (s) => String(s || "").slice(0, 10);
function minusDays(s, n) { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() - n); return iso(d); }
const notBefore = (s, today) => (s < today ? today : s);

/** Bis wann die Bedingungen erfüllt sein müssen, mit 2 Tagen Puffer (Geldeingänge brauchen manchmal einen Tag länger). */
export function condDue(o, opened, today) {
  o = o || {};
  if (known(o.condUntil)) return { d: notBefore(minusDays(day(o.condUntil), 2), today), est: false };
  if (known(o.condM) && Number(o.condM) > 0) return { d: notBefore(minusDays(iso(addM(opened, Number(o.condM))), 2), today), est: false };
  return { d: notBefore(minusDays(iso(addM(opened, 3)), 2), today), est: true };
}
/** Wann die Prämie ungefähr kommt. */
export function payoutDue(o, opened, today) {
  o = o || {};
  if (known(o.payDate)) return { d: notBefore(day(o.payDate), today), est: false };
  if (known(o.payM) && Number(o.payM) > 0) return { d: notBefore(iso(addM(opened, Number(o.payM))), today), est: false };
  return { d: iso(addM(today, 2)), est: true };
}
/** Ab wann man kündigen kann, ohne die Prämie zu gefährden (nach erhaltener Prämie). */
export function cancelFrom(o, opened, today) {
  o = o || {};
  if (known(o.keepM)) return { d: notBefore(iso(addM(opened, Number(o.keepM))), today), est: false };
  return { d: notBefore(iso(addM(opened, 6)), today), est: true };
}
