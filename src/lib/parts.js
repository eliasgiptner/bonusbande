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
     w     nur in der eigenen Aktion: zusätzliche Bedingung für die Prämie des Werbers (blockiert nichts)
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
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dateOk = (s) => typeof s === "string" && DATE_RE.test(s);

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
  if (p.w) o.w = true;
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
  const req = parts.map((p, i) => ({ p, i })).filter((x) => !x.p.opt && !x.p.w);
  const doneN = (x) => Math.min(Number((pd || [])[x.i]) || 0, x.p.n);
  const units = req.reduce((s, x) => s + x.p.n, 0), got = req.reduce((s, x) => s + doneN(x), 0);
  const full = req.filter((x) => doneN(x) >= x.p.n).length;
  return { req: req.length, full, open: req.length - full, frac: units ? got / units : 1 };
}

/* Kurzform für Erinnerungen, z. B. "Geldeingang ab 1.500 €" */
function shortLabel(p) {
  const T = TYPES[p.t];
  if (p.t === "sonst") return p.txt || "";
  if (isCheck(p)) return p.t === "guthaben" ? "Guthaben" + (p.min ? " von mindestens " + eur(p.min) : "") + " halten" : T[0];
  const amt = p.min ? " ab " + eur(p.min) : p.sum ? " von zusammen " + eur(p.sum) : "";
  const k = p.mon ? (p.je > 1 ? p.je : 1) : p.n;
  return (k > 1 ? k + " " + T[1] : T[0]) + amt;
}

/**
 * Erinnerungen für die einzelnen Bedingungen, solange sie noch offen sind.
 * Baustein "je Monat": eine Erinnerung in jedem noch offenen Monat, frühestens ab Beginn des Zeitraums
 * und ab heute, immer am Ersten des Monats (ist der Erste im laufenden Monat schon vorbei: heute).
 * Wurde „+“ schon in diesem Monat gedrückt, ist dieser Monat geschafft: Die Erinnerung beginnt im nächsten.
 * Sonst eine Erinnerung 2 Tage vor dem letzten Tag des Bausteins (bzw. `fallback`, die Frist der ganzen Aktion).
 * @param pdt pdt[i] = Tag (JJJJ-MM-TT), an dem bei Baustein i zuletzt „+“ gedrückt wurde (optional)
 * @returns [{date:"JJJJ-MM-TT", label, i}]
 */
/* Monatliche Bedingung in dem Monat von `day` schon abgehakt (letztes „+“ in pdt) */
function doneThisMonth(done, last, day) { return done > 0 && DATE_RE.test(last || "") && last.slice(0, 7) === day.slice(0, 7); }

/** Gibt es bei den Bausteinen gerade etwas zu tun? Offene Bedingungen zählen, außer monatliche,
 *  die in diesem Monat schon erfüllt sind oder deren erster Monat noch nicht begonnen hat.
 *  Ohne Bausteine: true (dann weiß die App es nicht besser). */
export function partsDueNow(parts, pd, opened, today, pdt) {
  if (!Array.isArray(parts) || !parts.length) return true;
  return parts.some((p, i) => {
    const done = Math.min(Number((pd || [])[i]) || 0, p.n);
    if (p.n - done <= 0) return false;
    if (!p.mon) return true;
    if (opened && iso(addM(opened, (p.ab_m || 1) - 1)).slice(0, 7) > today.slice(0, 7)) return false;
    return !doneThisMonth(done, (pdt || [])[i], today);
  });
}

export function partReminders(parts, pd, opened, today, fallback, pdt) {
  const r = [];
  if (!Array.isArray(parts) || !opened) return r;
  const minus2 = (s) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() - 2); return iso(d); };
  parts.forEach((p, i) => {
    const done = Math.min(Number((pd || [])[i]) || 0, p.n), left = p.n - done;
    if (left <= 0) return;
    const opt = p.w ? " (für deinen Werber)" : p.opt ? " (freiwillig)" : "";
    const due = partDue(p, opened);
    if (p.mon) {
      const start = iso(addM(opened, (p.ab_m || 1) - 1));
      let from = start > today ? start : today;
      /* Diesen Monat schon erledigt: erst im nächsten Monat wieder erinnern */
      if (doneThisMonth(done, (pdt || [])[i], from)) { const n1 = new Date(from + "T00:00:00"); from = iso(new Date(n1.getFullYear(), n1.getMonth() + 1, 1)); }
      /* Erinnerung immer am Ersten des Monats; im laufenden Monat (Erster schon vorbei) heute */
      let m = new Date(from + "T00:00:00"); m.setDate(1);
      for (let k = 0; k < left; k++) {
        const y = m.getFullYear(), mo = m.getMonth();
        let d = iso(new Date(y, mo, 1));
        if (d < from) d = from;
        if (due && d > due) break;
        r.push({ date: d, label: shortLabel(p) + " (" + (done + k + 1) + " von " + p.n + ")" + opt, i });
        m = new Date(y, mo + 1, 1); from = iso(m);
      }
      return;
    }
    const last = due || fallback || "";
    if (!last) return;
    let d = minus2(last);
    if (d < today) d = today;
    if (d > last) d = last;
    r.push({ date: d, label: shortLabel(p) + (left < p.n ? " (noch " + left + ")" : "") + ", spätestens " + fmt(last) + opt, i });
  });
  return r.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i));
}

/** Höchstzahl der Erinnerungen, die für Push in den gesicherten Stand kommen. */
export const MAX_PUSH_REM = 100;

/**
 * Erinnerungen für einzelne Bedingungen, die der Server als Push schickt (push_part_reminders, Migration 0019).
 * Nur Aktionen im Schritt „Bedingungen erfüllen“, ab heute, nach Datum sortiert, höchstens MAX_PUSH_REM.
 * @returns [{d:"JJJJ-MM-TT", b: Bank, t: Text, id: "<Aktion>:<Baustein>:<Nr>"}]
 */
export function pushReminders(items, today) {
  const r = [];
  (Array.isArray(items) ? items : []).forEach((a) => {
    if (!a || a.stage !== 1 || !Array.isArray(a.parts) || !a.parts.length) return;
    const seen = {};
    partReminders(a.parts, a.pd, a.opened || today, today, a.frist, a.pdt).forEach((x) => {
      if (x.date < today) return;
      const k = x.i + ":" + (seen[x.i] = (seen[x.i] || 0) + 1);
      r.push({ d: x.date, b: String(a.bank || "").slice(0, 60), t: String(x.label).slice(0, 120), id: String(a.id || a.bank || "").slice(0, 40) + ":" + k });
    });
  });
  r.sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  return r.slice(0, MAX_PUSH_REM);
}
