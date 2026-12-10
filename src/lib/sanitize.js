/* Bringt einen geladenen App-Stand in eine sichere Form, egal woher er kommt
   (Speicher des Browsers, importierte Backup-Datei, Cloud-Abgleich).
   Jedes Feld bekommt den erwarteten Typ und ein erlaubtes Format. So kann eine
   manipulierte Datei weder HTML einschleusen noch die App zum Absturz bringen. */
import { imgSrc } from "./util.js";
import { normParts } from "./parts.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCALID = /^[A-Za-z0-9_-]{1,40}$/;
const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
/* Produkte, die man bei einer Bank haben kann (Konto → Deine Banken) */
export const PRODUCTS = ["giro", "depot", "tagesgeld", "karte"];

const str = (v, max) => (v == null ? "" : String(v)).slice(0, max || 200);
const date = (v) => (DATE.test(String(v || "")) ? String(v) : "");
const uuid = (v) => (UUID.test(String(v || "")) ? String(v) : "");
function int(v, min, max) {
  const n = Math.round(Number(String(v == null ? "" : v).replace(",", ".")));
  return isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
}
function numOrEmpty(v, max) {
  if (v === "" || v == null) return "";
  return int(v, 0, max);
}

let seq = 0;
function item(a) {
  a = a && typeof a === "object" ? a : {};
  const o = {
    id: LOCALID.test(String(a.id || "")) ? String(a.id) : "x" + Date.now() + "-" + (seq++),
    poolId: uuid(a.poolId),
    bank: str(a.bank, 60),
    amount: numOrEmpty(a.amount, 100000),
    cond: str(a.cond, 500),
    stage: int(a.stage, 0, 4),
    sn: int(a.sn, 0, 100),
    sd: int(a.sd, 0, 100),
    su: str(a.su, 40),
    open: date(a.open), frist: date(a.frist), payout: date(a.payout), recv: date(a.recv), cancel: date(a.cancel),
    lock: int(a.lock, 0, 120),
    color: HEX.test(String(a.color || "")) ? a.color : "#64748b",
    ref: uuid(a.ref), refUser: uuid(a.refUser), refName: str(a.refName, 110), refCode: str(a.refCode, 300),
  };
  if (!o.ref) { o.refUser = ""; o.refName = ""; o.refCode = ""; }
  /* Eröffnet/gekündigt am und welche Daten nur geschätzt sind (Fristen) */
  if (date(a.opened)) o.opened = date(a.opened);
  if (date(a.cancelled)) o.cancelled = date(a.cancelled);
  if (a.est && typeof a.est === "object") {
    const est = {}; ["open", "frist", "payout", "cancel"].forEach((k) => { if (a.est[k]) est[k] = 1; });
    if (Object.keys(est).length) o.est = est;
  }
  /* Werbe-Art des gewählten Werbers */
  if (o.ref) {
    if (["link", "einzeln", "nachtraeglich", "angabe"].includes(a.refKind)) o.refKind = a.refKind;
    if (a.refNote) o.refNote = str(a.refNote, 400);
    if (a.refClaim !== "" && a.refClaim != null) o.refClaim = int(a.refClaim, 0, 24);
  }
  /* Bedingungs-Bausteine und Fortschritt je Baustein */
  const parts = normParts(a.parts);
  if (parts.length) {
    o.parts = parts;
    o.pd = parts.map((p, i) => int(Array.isArray(a.pd) ? a.pd[i] : 0, 0, p.n));
    /* Tag, an dem je Baustein zuletzt „+“ gedrückt wurde (für die Erinnerungen) */
    const pdt = parts.map((p, i) => date(Array.isArray(a.pdt) ? a.pdt[i] : ""));
    if (pdt.some(Boolean)) o.pdt = pdt;
  }
  if (a.doneSent) o.doneSent = true;
  if (a.refAsked) o.refAsked = true;
  if (a.keep) o.keep = true;
  if (a.sp === "ja" || a.sp === "nein") o.sp = a.sp;
  if (date(a.refOk)) o.refOk = date(a.refOk);
  if (a.buddy && typeof a.buddy === "object" && uuid(a.buddy.u)) {
    o.buddy = { u: uuid(a.buddy.u), name: str(a.buddy.name, 110), amt: int(a.buddy.amt, 0, 10000000), st: int(a.buddy.st, 0, 3), t: int(a.buddy.t, 0, 9e15) };
  }
  return o;
}

export function sanitizeState(s) {
  s = s && typeof s === "object" ? s : {};
  const P = s.profile && typeof s.profile === "object" ? s.profile : {};
  const profile = {
    onboarded: !!P.onboarded,
    first: str(P.first, 50).trim(), last: str(P.last, 50).trim(),
    birth: date(P.birth),
    photo: imgSrc(P.photo),
    tax: ["yes", "no"].includes(P.tax) ? P.tax : "",
    cap: int(P.cap, 0, 100000000),
    capVis: P.capVis === "friends" ? "friends" : "me",
    zins: !!P.zins,
    zcap: int(P.zcap || 5000, 0, 100000000),
    zmon: [3, 6, 9, 12].includes(Number(P.zmon)) ? Number(P.zmon) : 6,
    history: (Array.isArray(P.history) ? P.history : []).slice(0, 300)
      .filter((h) => h && typeof h === "object" && String(h.bank || "").trim())
      .map((h) => {
        const o = { bank: str(h.bank, 60), closed: date(h.closed) };
        /* Welche Produkte man dort hatte (für Regeln wie „nur ein früheres Girokonto zählt“) */
        const prod = (Array.isArray(h.prod) ? h.prod : []).filter((x, i, a) => PRODUCTS.indexOf(x) >= 0 && a.indexOf(x) === i);
        if (prod.length) o.prod = prod;
        return o;
      }),
  };
  profile.name = (profile.first + " " + profile.last).trim() || str(P.name, 110);
  profile.liq = profile.capVis === "friends" ? profile.cap : 0;
  const known = {};
  if (s.known && typeof s.known === "object") Object.keys(s.known).forEach((k) => { if (UUID.test(k)) known[k] = true; });
  const out = {
    v: 2, seedV: int(s.seedV, 0, 1000),
    profile,
    items: (Array.isArray(s.items) ? s.items : []).slice(0, 500).map(item),
    known, used: {},
  };
  /* Eindeutige IDs: doppelte bekommen eine neue */
  const seen = {};
  out.items.forEach((i) => { if (seen[i.id]) i.id = "x" + Date.now() + "-" + (seq++); seen[i.id] = 1; });
  if (s._sync && typeof s._sync === "object" && UUID.test(String(s._sync.uid || ""))) {
    out._sync = { uid: s._sync.uid, version: int(s._sync.version, 0, 9e15), dirty: !!s._sync.dirty };
  }
  if (date(s.spAsk)) out.spAsk = date(s.spAsk);
  /* Hinweis „Benachrichtigungen aktivieren“: wie oft schon und wann zuletzt (lib/pushask.js) */
  if (s.pushAsk && typeof s.pushAsk === "object" && !Array.isArray(s.pushAsk)) out.pushAsk = { n: int(s.pushAsk.n, 0, 3), last: date(s.pushAsk.last) };
  /* Erhaltene Werber-Prämien (eigene Liste, auch für außerhalb der App Geworbene) */
  const WPID = /^[A-Za-z0-9_-]{1,100}$/;
  const wp = (Array.isArray(s.wp) ? s.wp : []).slice(0, 500).filter((w) => w && typeof w === "object" && WPID.test(String(w.id || "")) && String(w.bank || "").trim())
    .map((w) => {
      const o = { id: String(w.id), bank: str(w.bank, 60), name: str(w.name, 60), amount: int(w.amount, 0, 100000), recv: date(w.recv) };
      if (w.sp === "ja" || w.sp === "nein") o.sp = w.sp;
      return o;
    });
  if (wp.length) out.wp = wp;
  /* Selbst eingetragene eigene Prämien (z. B. von Aktionen außerhalb der App) */
  const pr = (Array.isArray(s.pr) ? s.pr : []).slice(0, 500).filter((w) => w && typeof w === "object" && WPID.test(String(w.id || "")) && String(w.bank || "").trim())
    .map((w) => {
      const o = { id: String(w.id), bank: str(w.bank, 60), amount: int(w.amount, 0, 100000), recv: date(w.recv) };
      if (w.sp === "ja" || w.sp === "nein") o.sp = w.sp;
      return o;
    });
  if (pr.length) out.pr = pr;
  /* Nachfragen zur Werber-Prämie: {id: {n: so oft „noch nicht da“, last: zuletzt am}} */
  if (s.wpAsk && typeof s.wpAsk === "object" && !Array.isArray(s.wpAsk)) {
    const wa = {};
    Object.keys(s.wpAsk).slice(0, 500).forEach((k) => {
      const a = s.wpAsk[k];
      if (!WPID.test(k) || !a || typeof a !== "object") return;
      wa[k] = { n: int(a.n, 0, 3), last: date(a.last) };
    });
    if (Object.keys(wa).length) out.wpAsk = wa;
  }
  if (s.exportedAt) out.exportedAt = int(s.exportedAt, 0, 9e15);
  return out;
}
