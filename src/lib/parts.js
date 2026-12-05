/* Bedingungs-Bausteine einer Aktion.
   Eine Aktion hat eine Liste von Bausteinen. Jeder Baustein ist ein kleines Objekt:
     t     Typ (siehe TYPES)
     n     wie oft (bei Haken-Typen immer 1)
     mon   true: je Kalendermonat, n = Anzahl Monate
     je    bei mon: so oft pro Monat (Standard 1)
     folge true: die Monate müssen aufeinanderfolgen
     min   Mindestbetrag in € je Vorgang
     sum   Summe in € (mit mon: je Monat, sonst insgesamt), z. B. Kartenumsatz 500 €
     fremd true: nicht von eigenen Konten (keine Eigenüberweisungen)
     ab_m  frühestens ab dem soundsovielten Monat nach der Eröffnung
     bis_m innerhalb von so vielen Monaten nach der Eröffnung
     bis   oder bis zu diesem Tag (JJJJ-MM-TT)
     txt   Hinweis bzw. bei "sonst" die Bedingung selbst
     opt   true: freiwillig (z. B. Zusatzprämie), blockiert das Weiterschieben nicht
     amt   Teilprämie in €
   Leer heißt immer: steht nicht in den Bedingungen. Gleich aufgebaut wie die Prüfung in
   supabase/migrations/0009_bedingungen.sql. */
import { addM, iso, fmt, eur } from "./util.js";

/* [Einzahl, Mehrzahl, Haken statt Zähler] */
export const TYPES = {
  geld: ["Geldeingang", "Geldeingänge"],
  karte: ["Kartenzahlung", "Kartenzahlungen"],
  lastschrift: ["Lastschrift", "Lastschriften"],
  ueberweisung: ["Überweisung", "Überweisungen"],
  trans: ["Transaktion", "Transaktionen"],
  sparplan: ["Sparplan-Ausführung", "Sparplan-Ausführungen"],
  trade: ["Wertpapierkauf", "Wertpapierkäufe"],
  wechsel: ["Zahlungspartner per Kontowechsel", "Zahlungspartner per Kontowechsel"],
  guthaben: ["Guthaben halten", "Guthaben halten", true],
  login: ["Login in die App", "Login in die App", true],
  einw: ["Einwilligung", "Einwilligung", true],
  karte_ant: ["Karte beantragen", "Karte beantragen", true],
  sonst: ["Sonstiges", "Sonstiges", true],
};
export const MAX_PARTS = 12;

const int = (v, lo, hi) => {
  if (v === "" || v === null || v === undefined || isNaN(Number(v))) return null;
  return Math.max(lo, Math.min(hi, Math.round(Number(v))));
};
const dateOk = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Baustein säubern: unbekannte Felder weg, Zahlen begrenzen. null, wenn unbrauchbar. */
export function normPart(p) {
  if (!p || typeof p !== "object" || !TYPES[p.t]) return null;
  const chk = !!TYPES[p.t][2], o = { t: p.t };
  /* Haken-Bausteine zählen einmal, mit "je Monat" aber jeden Monat (z. B. jeden Monat einloggen) */
  if (p.mon) o.mon = true;
  o.n = chk && !o.mon ? 1 : int(p.n, 1, 100) || 1;
  if (o.mon && p.folge) o.folge = true;
  const je = o.mon ? int(p.je, 1, 100) : null; if (je && je > 1) o.je = je;
  const mn = int(p.min, 0, 1000000); if (mn) o.min = mn;
  const sm = int(p.sum, 0, 1000000); if (sm) o.sum = sm;
  if (p.fremd) o.fremd = true;
  const ab = int(p.ab_m, 1, 60); if (ab) o.ab_m = ab;
  const bm = int(p.bis_m, 0, 60); if (bm !== null && bm > 0) o.bis_m = bm;
  if (dateOk(p.bis)) o.bis = p.bis;
  const tx = String(p.txt || "").trim().slice(0, 200); if (tx) o.txt = tx;
  if (p.opt) o.opt = true;
  const am = int(p.amt, 0, 100000); if (am) o.amt = am;
  if (p.t === "sonst" && !o.txt) return null;
  return o;
}
export function normParts(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normPart).filter(Boolean).slice(0, MAX_PARTS);
}
export function isCheck(p) { return !!(TYPES[p.t] || [])[2]; }

/** Was zu tun ist, in Worten (ohne Frist). */
export function partLabel(p) {
  const T = TYPES[p.t];
  if (!T) return "";
  if (p.sum && p.n === 1 && !p.mon && !p.min && !isCheck(p) && p.t !== "sonst") return T[1] + " von zusammen mindestens " + eur(p.sum) + (p.fremd ? ", nicht von eigenen Konten" : "");
  const extra = (p.sum ? (p.mon ? ", je Monat zusammen mindestens " : ", zusammen mindestens ") + eur(p.sum) : "") + (p.fremd ? ", nicht von eigenen Konten" : "");
  return baseLabel(p, T) + extra;
}
function baseLabel(p, T) {
  const months = " in " + p.n + (p.n === 1 ? " Monat" : " Monaten") + (p.folge && p.n > 1 ? " in Folge" : "") + (p.n > 1 ? ", je Monat einmal" : "");
  if (p.t === "sonst") return (p.txt || "") + (p.mon ? months : "");
  const amt = p.min ? " ab " + eur(p.min) : "";
  if (p.t === "guthaben") return "Guthaben" + (p.min ? " von mindestens " + eur(p.min) : "") + " halten" + (p.mon ? ", " + p.n + (p.n === 1 ? " Monat" : " Monate") + (p.folge && p.n > 1 ? " in Folge" : "") : "");
  if (isCheck(p)) return T[0] + (p.mon ? months : "");
  if (p.mon && p.je > 1) return p.je + " " + T[1] + amt + " je Monat, " + p.n + (p.n === 1 ? " Monat" : " Monate") + (p.folge && p.n > 1 ? " in Folge" : "");
  if (p.mon) return T[0] + amt + " in " + p.n + (p.n === 1 ? " Monat" : " Monaten") + (p.folge && p.n > 1 ? " in Folge" : "") + (p.n > 1 ? ", je Monat einmal" : "");
  return (p.n > 1 ? p.n + " " + T[1] : T[0]) + amt;
}
/** Zeitraum in Worten; mit Eröffnungsdatum als echtes Datum. */
export function partWhen(p, opened) {
  const w = [];
  if (p.ab_m) w.push(opened ? "ab " + fmt(iso(addM(opened, p.ab_m - 1))) : "ab dem " + p.ab_m + ". Monat");
  const d = partDue(p, opened);
  if (d) w.push("bis " + fmt(d));
  else if (p.bis_m) w.push("innerhalb von " + p.bis_m + (p.bis_m === 1 ? " Monat" : " Monaten") + " nach Eröffnung");
  return w.join(", ");
}
/** Spätester Tag für diesen Baustein ("" = unbekannt). Bei bis_m und bis gilt das frühere. */
export function partDue(p, opened) {
  const a = p.bis_m && opened ? iso(addM(opened, p.bis_m)) : "", b = p.bis || "";
  if (a && b) return a < b ? a : b;
  return a || b;
}
/** Fortschritt: pd[i] = wie oft Baustein i erledigt ist. */
export function partsState(parts, pd) {
  const req = parts.map((p, i) => ({ p, i })).filter((x) => !x.p.opt);
  const doneN = (x) => Math.min(Number((pd || [])[x.i]) || 0, x.p.n);
  const units = req.reduce((s, x) => s + x.p.n, 0), got = req.reduce((s, x) => s + doneN(x), 0);
  const full = req.filter((x) => doneN(x) >= x.p.n).length;
  return { req: req.length, full, open: req.length - full, frac: units ? got / units : 1 };
}
