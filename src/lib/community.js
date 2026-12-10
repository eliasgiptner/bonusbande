/* Community-Daten aus Supabase: Aktionen-Pool, Zinsen, Freunde, Ranking,
   Werbelinks, Hilfe-Chat und Nachrichten an den Admin.
   Was jemand sehen und ändern darf, entscheidet die Datenbank
   (supabase/migrations/0002_community.sql). Die App zeigt nur an.
   Pool und Zinsen werden lokal zwischengespeichert, damit die App offline startet. */
import { sb, currentUser } from "./cloud.js";
import { bankKey, bankName } from "./banks.js";
import { normParts } from "./parts.js";

const CACHE = "praemio-cache-v1";

/** Zwischenspeicher. Wird beim Start aus localStorage gefüllt und dann aus der Cloud aktualisiert. */
export const C = {
  pool: [],        // freigegebene Aktionen (+ eigene Meldungen)
  rates: [],       // Tagesgeld-Zinsen
  people: [],      // Freunde, Anfragen an mich, meine Anfragen
  ranking: [],     // ich + Freunde, laufender Monat
  absahner: null,  // meiste Prämien (€) im Vormonat unter mir + Freunden (0020)
  done: {},        // offer_id -> true: von mir als geschafft gemeldet
  myRefs: {},      // offer_id -> {id, code}: meine geteilten Werbelinks
  bankRefs: {},    // bankKey -> {id, bank, code, …}: meine Werbelinks je Bank (Portfolio)
  bankInfo: {},    // bankKey -> Werbe-Regel der Bank vom Prämio-Team (0008)
  referrals: [],   // Wer mich als Werber gewählt hat (0008)
  pauses: {},      // bankKey -> {id, bank, from}: ab wann mein Werben pausiert (0014)
  admin: false,
  loaded: false,   // true, sobald einmal aus der Cloud geladen wurde
};

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    if (c && Array.isArray(c.pool)) { C.pool = c.pool; C.rates = c.rates || []; }
    if (c && c.uid && currentUser() && c.uid === currentUser().id) {
      C.people = c.people || []; C.ranking = c.ranking || []; C.absahner = c.absahner || null; C.done = c.done || {}; C.myRefs = c.myRefs || {}; C.bankRefs = c.bankRefs || {}; C.bankInfo = c.bankInfo || {}; C.referrals = c.referrals || []; C.admin = !!c.admin;
    }
  } catch (e) { /* Cache ist nur eine Beschleunigung */ }
}
function writeCache() {
  const u = currentUser();
  try {
    localStorage.setItem(CACHE, JSON.stringify({
      pool: C.pool, rates: C.rates, uid: u ? u.id : null,
      people: u ? C.people : [], ranking: u ? C.ranking : [], absahner: u ? C.absahner : null, done: u ? C.done : {}, myRefs: u ? C.myRefs : {}, bankRefs: u ? C.bankRefs : {}, bankInfo: C.bankInfo, referrals: u ? C.referrals : [], admin: u ? C.admin : false,
    }));
  } catch (e) { /* voll oder privat: egal */ }
}
export function clearCache() {
  C.people = []; C.ranking = []; C.absahner = null; C.done = {}; C.myRefs = {}; C.bankRefs = {}; C.referrals = []; C.pauses = {}; C.admin = false;
  try { localStorage.removeItem(CACHE); } catch (e) {}
}
export function initCache() { readCache(); }

function check(res) {
  if (res.error) throw res.error;
  return res.data;
}

/* ---------- Umwandlung Datenbank <-> App ---------- */
export function offerFromDb(r) {
  const u = currentUser();
  return {
    id: r.id, bank: r.bank, amount: r.amount, cond: r.cond, sn: r.steps || 0, su: r.step_unit || "",
    link: r.link || "", until: r.valid_until || "", minAge: r.min_age || 0, maxAge: r.max_age || 0,
    lock: r.lock_months || 0, refLimit: r.ref_limit || 0, schufa: !!r.schufa, status: r.status,
    /* Fristen (0006_fristen.sql); "" = steht nicht in den Bedingungen */
    condM: r.cond_months ?? "", condUntil: r.cond_until ? String(r.cond_until).slice(0, 10) : "",
    payM: r.payout_months ?? "", payDate: r.payout_date ? String(r.payout_date).slice(0, 10) : "", keepM: r.keep_months ?? "",
    by: u && r.created_by === u.id ? "me" : r.created_by || "",
    /* Bedingungs-Bausteine (0009_bedingungen.sql), leer = nur Schritte wie bisher */
    parts: normParts(r.parts),
    /* Kontoführung (0010_kontofuehrung.sql), "" = noch nicht geprüft */
    fee: r.fee ?? "", freeIn: r.free_in ?? "", freeAge: r.free_age ?? "", freeEdu: !!r.free_edu, feeNote: r.fee_note || "",
    /* Einheitliche Angaben (0011_aktion_details.sql); leer = steht nicht in den Bedingungen */
    lockNever: !!r.lock_never, lockScope: r.lock_scope || "", lockBanks: r.lock_banks || "", lockGroup: r.lock_group ?? "", residentDe: r.resident_de ?? "",
    product: r.product || "", payKind: r.payout_kind || "", payNote: r.payout_note || "", code: r.promo_code || "",
    openVia: r.open_via || "", ident: r.ident || "", refCombo: r.ref_combo ?? "", source: r.source || "",
    checked: r.checked_at ? String(r.checked_at).slice(0, 10) : "",
    /* Werber-Prämie (0013_werber_praemie.sql); leer = steht nicht in den Bedingungen */
    refBonus: r.ref_bonus ?? "", refWhen: r.ref_when || "", refParts: normParts(r.ref_parts), refDays: r.ref_days ?? "",
  };
}
/* Gibt es die Fristen-Spalten schon (0006_fristen.sql gelaufen)? Sonst lässt die App sie beim Speichern weg. */
let HAS_FRISTEN = true;
/* Gibt es die Spalte für Bedingungs-Bausteine schon (0009)? */
let HAS_PARTS = false;
/* Gibt es die Spalten zur Kontoführung schon (0010)? */
let HAS_FEE = false;
/* Gibt es die einheitlichen Angaben schon (0011)? */
let HAS_DETAILS = false;
/* Gibt es die Angaben zur Werber-Prämie schon (0013)? */
let HAS_REFBONUS = false;
const ONE_OF = (v, list) => (list.indexOf(v) >= 0 ? v : null);
const TRI = (v) => (v === true || v === "ja" ? true : v === false || v === "nein" ? false : null);
export function offerToDb(o) {
  const n = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const opt = (v, max) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? null : n(v, 0, max));
  const fr = !HAS_FRISTEN ? {} : {
    cond_months: opt(o.condM, 60), cond_until: o.condUntil || null,
    payout_months: opt(o.payM, 60), payout_date: o.payDate || null, keep_months: opt(o.keepM, 120),
  };
  const pa = HAS_PARTS ? { parts: normParts(o.parts).length ? normParts(o.parts) : null } : {};
  const dec = (v) => (v === "" || v === null || v === undefined || isNaN(Number(String(v).replace(",", "."))) ? null
    : Math.max(0, Math.min(100, Math.round(Number(String(v).replace(",", ".")) * 100) / 100)));
  const pos = (v, max) => { const x = opt(v, max); return x ? x : null; };
  const fe = !HAS_FEE ? {} : {
    fee: dec(o.fee), free_in: pos(o.freeIn, 100000), free_age: pos(o.freeAge, 120), free_edu: !!o.freeEdu,
    fee_note: String(o.feeNote || "").trim().slice(0, 300) || null,
  };
  const txt = (v, max) => String(v || "").trim().slice(0, max) || null;
  const de = !HAS_DETAILS ? {} : {
    lock_never: !!o.lockNever, lock_scope: ONE_OF(o.lockScope, ["konto", "alle", "karte"]), lock_banks: txt(o.lockBanks, 200), lock_group: TRI(o.lockGroup),
    resident_de: TRI(o.residentDe), product: txt(o.product, 120),
    payout_kind: ONE_OF(o.payKind, ["geld", "gutschein", "punkte", "zins", "sache"]), payout_note: txt(o.payNote, 100),
    promo_code: txt(String(o.code || "").replace(/\s+/g, ""), 60), open_via: ONE_OF(o.openVia, ["online", "filiale"]),
    ident: ONE_OF(o.ident, ["video", "post", "eid"]), ref_combo: TRI(o.refCombo),
    source: /^https:\/\/[^\s"'<>]+$/i.test(String(o.source || "").trim()) ? String(o.source).trim().slice(0, 500) : null,
    checked_at: /^\d{4}-\d{2}-\d{2}$/.test(o.checked || "") ? o.checked : null,
  };
  const wb = !HAS_REFBONUS ? {} : {
    ref_bonus: opt(o.refBonus, 100000), ref_when: ONE_OF(o.refWhen, ["eroeffnung", "bedingungen", "praemie"]),
    ref_parts: normParts(o.refParts).length ? normParts(o.refParts) : null, ref_days: opt(o.refDays, 730),
  };
  return {
    ...fr,
    ...pa,
    ...fe,
    ...de,
    ...wb,
    bank: String(o.bank || "").trim().slice(0, 60),
    amount: n(o.amount, 0, 100000),
    cond: String(o.cond || "").trim().slice(0, 500),
    steps: n(o.sn, 0, 100),
    step_unit: String(o.su || "").trim().slice(0, 40),
    link: String(o.link || "").trim().slice(0, 500),
    valid_until: o.until || null,
    min_age: n(o.minAge, 0, 120),
    max_age: n(o.maxAge, 0, 120),
    lock_months: n(o.lock, 0, 120),
    ref_limit: n(o.refLimit, 0, 1000),
    schufa: !!o.schufa,
  };
}
function rateFromDb(r) {
  return { id: r.id, bank: r.bank, r: Number(r.rate), n: r.months, r2: Number(r.rate_after), max: r.max_amount, at: r.updated_at };
}
export function personName(p) { return ((p.first_name || "") + " " + (p.last_name || "")).trim() || "Unbekannt"; }
function person(p) {
  return { id: p.id, name: personName(p), color: "", dev: !!p.is_admin, rel: p.rel || "none", liq: p.liq || 0 };
}

/* ---------- Laden ---------- */
/** Pool und Zinsen: auch ohne Konto lesbar. */
export async function loadPublic() {
  const [o, r, bi] = await Promise.all([
    sb.from("offers").select("*").order("amount", { ascending: false }).limit(500),
    sb.from("rates").select("*").order("rate", { ascending: false }).limit(200),
    sb.from("bank_info").select("*").limit(500),
  ]);
  /* Werbe-Arten (0008): fehlt die Tabelle noch, arbeitet die App wie bisher mit einem Link je Bank */
  HAS_KINDS = !bi.error;
  HAS_CANCELURL = !!(bi.data && bi.data.length && "cancel_url" in bi.data[0]);
  HAS_REFCODE = !!(bi.data && bi.data.length && "ref_code" in bi.data[0]);
  C.bankInfo = {}; (bi.data || []).forEach((x) => { C.bankInfo[bankKey(x.bank)] = bankInfoFromDb(x); });
  const rows = check(o);
  if (rows.length) { HAS_FRISTEN = "cond_months" in rows[0]; HAS_PARTS = "parts" in rows[0]; HAS_FEE = "fee" in rows[0]; HAS_DETAILS = "promo_code" in rows[0]; HAS_REFBONUS = "ref_bonus" in rows[0]; }
  C.pool = rows.map(offerFromDb);
  C.rates = check(r).map(rateFromDb);
  writeCache();
}

/** Alles, was nur mit Konto geht. */
export async function loadMine() {
  const u = currentUser();
  if (!u) return;
  const [pe, ra, dn, rf, pr] = await Promise.all([
    sb.rpc("my_people"),
    sb.rpc("friends_ranking"),
    sb.from("completions").select("offer_id").eq("user_id", u.id),
    sb.from("ref_links").select("*").eq("user_id", u.id),
    sb.from("profiles").select("is_admin").eq("id", u.id).maybeSingle(),
  ]);
  C.people = check(pe).map(person);
  C.ranking = check(ra).map((x) => ({ ...person(x), me: x.id === u.id, done: x.done, helped: x.helped, added: x.added, active: x.active, score: x.score }));
  C.done = {}; check(dn).forEach((x) => { C.done[x.offer_id] = true; });
  C.myRefs = {}; check(rf).forEach((x) => { C.myRefs[x.offer_id] = { id: x.id, code: x.code, fromBank: !!x.from_bank }; });
  C.admin = !!(check(pr) || {}).is_admin;
  await loadAbsahner(u);
  await loadBankRefs(u);
  await loadPauses(u);
  try { await loadReferrals(); } catch (e) { console.warn(e); }
  C.loaded = true;
  writeCache();
}

/** Prämien-Absahner des Vormonats. Vor Migration 0020 gibt es die Funktion nicht: dann eben keiner. */
async function loadAbsahner(u) {
  const r = await sb.rpc("friends_absahner");
  const x = !r.error && Array.isArray(r.data) ? r.data[0] : null;
  C.absahner = x ? { ...person(x), me: x.id === u.id, amount: x.amount, done: x.done } : null;
}

export async function refreshAll() {
  await loadPublic();
  if (currentUser()) await loadMine();
}

/* ---------- Freunde ---------- */
export async function searchPeople(q) {
  return check(await sb.rpc("search_people", { q: String(q || "").slice(0, 60) })).map(person);
}
export async function requestFriend(id) { return check(await sb.rpc("request_friend", { target: id })); }
export async function respondFriend(id, accept) { check(await sb.rpc("respond_friend", { from_user: id, accept: !!accept })); }
export async function removeFriend(id) { check(await sb.rpc("remove_friend", { other: id })); }

/** Wie viel ich Freunden als Geld-Partner vorstrecken kann. 0 = nicht anzeigen. */
export async function setFriendInfo(liq) {
  const u = currentUser();
  if (!u) return;
  const v = Math.max(0, Math.min(10000000, Math.round(Number(liq) || 0)));
  if (!v) { check(await sb.from("friend_info").delete().eq("user_id", u.id)); return; }
  check(await sb.from("friend_info").upsert({ user_id: u.id, liq: v, updated_at: new Date().toISOString() }));
}

/* ---------- Pool ---------- */
export async function submitOffer(o) {
  /* Admins veröffentlichen direkt, alle anderen landen in der Prüfung (erzwingt die Datenbank) */
  const row = check(await sb.from("offers").insert({ ...offerToDb(o), status: C.admin ? "ok" : "review" }).select("*").single());
  const x = offerFromDb(row);
  C.pool.push(x); writeCache();
  return x;
}
export async function adminQueue() {
  const rows = check(await sb.from("offers").select("*").eq("status", "review").order("created_at").limit(100));
  const ids = [...new Set(rows.map((r) => r.created_by).filter(Boolean))];
  const names = await namesFor(ids);
  return rows.map((r) => ({ ...offerFromDb(r), byName: names[r.created_by] || "Gelöschtes Konto" }));
}
export async function setOfferStatus(id, status) {
  check(await sb.from("offers").update({ status }).eq("id", id));
}
export async function updateOffer(id, o) {
  check(await sb.from("offers").update(offerToDb(o)).eq("id", id));
}

/* ---------- Zinsen (nur Admin) ---------- */
export async function addRate(t) {
  check(await sb.from("rates").insert({
    bank: String(t.bank || "").trim().slice(0, 60), rate: Number(t.r) || 0, months: Math.round(Number(t.n) || 0),
    rate_after: Number(t.r2) || 0, max_amount: Math.round(Number(t.max) || 0),
  }));
}
export async function deleteRate(id) { check(await sb.from("rates").delete().eq("id", id)); }

/* ---------- Geschafft ---------- */
export async function markCompleted(offerId) {
  if (!currentUser() || C.done[offerId]) return;
  const r = await sb.from("completions").insert({ offer_id: offerId });
  if (r.error && r.error.code !== "23505") throw r.error;
  C.done[offerId] = true; writeCache();
  /* Wer mich geworben hat, bekommt den Erfolg angerechnet */
  await sb.from("ref_uses").update({ status: "done" }).eq("user_id", currentUser().id).eq("offer_id", offerId);
}
/** Konto eröffnet: erlaubt, den eigenen Werbelink schon jetzt zu teilen (Migration 0012).
    Fehlt die Tabelle noch, passiert nichts; Teilen geht dann erst nach der Prämie. */
export async function markOpened(offerId) {
  if (!currentUser()) return;
  const r = await sb.from("openings").insert({ offer_id: offerId });
  if (r.error && r.error.code !== "23505") console.warn(r.error);
}
/** „Geschafft“ zurücknehmen (Schritt zurück oder Aktion gelöscht). Ein Werbelink zählt dann auch nicht mehr als Erfolg. */
export async function unmarkCompleted(offerId) {
  if (!currentUser()) return;
  const uid = currentUser().id;
  check(await sb.from("completions").delete().eq("user_id", uid).eq("offer_id", offerId));
  await sb.from("ref_uses").update({ status: "started" }).eq("user_id", uid).eq("offer_id", offerId);
  delete C.done[offerId]; writeCache();
}
/** Wer von meinen Freunden (oder ich) hat diese Aktion geschafft? */
export async function helpers(offerId) {
  const rows = check(await sb.from("completions").select("user_id").eq("offer_id", offerId).limit(200));
  const byId = {}; C.people.forEach((p) => { byId[p.id] = p; });
  return rows.map((r) => byId[r.user_id]).filter(Boolean);
}
export async function doneCount(offerId) { return check(await sb.rpc("offer_done_count", { p_offer: offerId })) || 0; }

/* ---------- Werbelinks ---------- */
/* ---------- Werbe-Arten (Migration 0008) ----------
   link          ein Link/Code für alle
   einzeln       je geworbener Person ein eigener Link (Link-Register, die Datenbank teilt zu)
   nachtraeglich kein Link, der Werber meldet die Person nach der Eröffnung bei der Bank
   angabe        kein Link, die geworbene Person gibt bei der Eröffnung Angaben des Werbers an */
export let HAS_KINDS = false;
export const KINDS = ["link", "einzeln", "nachtraeglich", "angabe"];
export const PERIODS = ["monat", "quartal", "jahr", "gesamt"];
function bankInfoFromDb(x) {
  return { id: x.id, bank: x.bank, kind: x.ref_kind || "", max: x.ref_max ?? null, period: x.ref_period || "jahr", claimM: x.claim_months ?? null, note: x.ref_note || "", source: x.source || "", checked: x.checked_at || "", cancelUrl: x.cancel_url || "", code: typeof x.ref_code === "boolean" ? x.ref_code : null };
}
/** Gilt für mich bei dieser Bank: meine eigene Angabe, sonst die Vorgabe des Prämio-Teams (Migration 0017).
    pre = Vorgabe aus den Bedingungen der Bank, mit der die Werben-Seite vorausfüllt. own_max null = Vorgabe übernehmen. */
export function bankRule(bank) {
  const k = bankKey(bank), i = C.bankInfo[k] || {}, r = C.bankRefs[k] || {};
  const ownMax = r.own_max !== null && r.own_max !== undefined;
  const preMax = i.max !== null && i.max !== undefined;
  return {
    kind: r.own_kind || i.kind || "link",
    max: ownMax ? r.own_max : preMax ? i.max : null,
    period: ownMax || !preMax ? (r.own_period || "jahr") : i.period,
    pre: { kind: i.kind || "", code: i.code ?? null, max: preMax ? i.max : null, period: preMax ? i.period : "", source: i.source || "" },
    claimM: i.claimM ?? null, note: i.note || "", source: i.source || "",
  };
}
/** Admin: Werbe-Regel einer Bank speichern (gleiche Bank = ändern) oder löschen */
export async function saveBankInfo(f) {
  const n = (v, max) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? null : Math.max(0, Math.min(max, Math.round(Number(v)))));
  const row = {
    bank: bankName(f.bank).slice(0, 80), ref_kind: KINDS.includes(f.kind) ? f.kind : null, ref_max: n(f.max, 1000),
    ref_period: PERIODS.includes(f.period) ? f.period : "jahr", claim_months: n(f.claimM, 24),
    ref_note: String(f.note || "").trim().slice(0, 400), source: String(f.source || "").trim().slice(0, 500), checked_at: new Date().toISOString().slice(0, 10),
  };
  if (HAS_CANCELURL) row.cancel_url = String(f.cancelUrl || "").trim().slice(0, 500);
  /* Link oder Code (Migration 0021): "code" = Code für alle, "einzelnc" = eigener Code je Person */
  if (f.kind === "code" || f.kind === "einzelnc") row.ref_kind = f.kind === "code" ? "link" : "einzeln";
  if (HAS_REFCODE) row.ref_code = f.kind === "code" || f.kind === "einzelnc" ? true : f.kind === "link" || f.kind === "einzeln" ? false : null;
  const old = C.bankInfo[bankKey(row.bank)];
  if (old && old.id) check(await sb.from("bank_info").update(row).eq("id", old.id));
  else check(await sb.from("bank_info").insert(row));
}
export async function deleteBankInfo(id) { check(await sb.from("bank_info").delete().eq("id", id)); }
/** Wer hat mich als Werber gewählt? */
export async function loadReferrals() {
  if (!HAS_KINDS || !currentUser()) { C.referrals = []; return C.referrals; }
  const rows = check(await sb.rpc("my_referrals"));
  const names = await namesFor(rows.map((x) => x.user_id));
  C.referrals = rows.map((x) => ({ user: x.user_id, name: names[x.user_id] || "Jemand", offer: x.offer_id, bank: x.bank, kind: x.kind, status: x.status,
    at: String(x.created_at || "").slice(0, 10), opened: x.opened_at || "", reported: !!x.reported_at, claimUntil: x.claim_until || "",
    refOk: x.ref_ok_at || "", refBonus: x.ref_bonus ?? "", refWhen: x.ref_when || "", refDays: x.ref_days ?? "" }));
  writeCache();
  return C.referrals;
}
export async function markReported(userId, offerId, done) {
  check(await sb.rpc("ref_mark_reported", { p_user: userId, p_offer: offerId, p_done: !!done }));
  const x = C.referrals.find((r) => r.user === userId && r.offer === offerId);
  if (x) x.reported = !!done;
  writeCache();
}
/** Geworbene Person: Konto eröffnet (Datum) bzw. zurückgenommen (null). Bei „nachträglich“ bekommt der Werber Bescheid. */
/** Geworbene Person: alles für die Werber-Prämie erfüllt (Datum) oder zurückgenommen (null). Ohne 0013 passiert nichts. */
export async function refOk(offerId, date) {
  const u = currentUser();
  if (!HAS_KINDS || !HAS_REFBONUS || !u) return;
  check(await sb.from("ref_uses").update({ ref_ok_at: date || null }).eq("user_id", u.id).eq("offer_id", offerId));
}
export async function refOpened(offerId, date) {
  const u = currentUser();
  if (!HAS_KINDS || !u) return;
  check(await sb.from("ref_uses").update({ opened_at: date || null }).eq("user_id", u.id).eq("offer_id", offerId));
}
/** Link-Register: Einzel-Links hinzufügen und löschen */
export async function addRefCodes(bank, codes) {
  const rows = codes.map((c) => ({ bank: bankName(bank).slice(0, 80), code: String(c).trim().slice(0, 300) })).filter((x) => x.code);
  if (!rows.length) return;
  check(await sb.from("bank_ref_codes").insert(rows));
  await loadBankRefs(currentUser());
  writeCache();
}
export async function deleteRefCode(id) {
  check(await sb.from("bank_ref_codes").delete().eq("id", id));
  await loadBankRefs(currentUser());
  writeCache();
}

export async function refChoices(offerId) {
  const rows = check(await sb.rpc("ref_choices", { p_offer: offerId }));
  const u = currentUser(), ids = rows.map((r) => r.user_id);
  const names = await namesFor(ids);
  return rows.filter((r) => r.user_id !== u.id).map((r) => ({
    id: r.ref_id, user: r.user_id, name: names[r.user_id] || "Unbekannt", code: r.code, used: r.used, count: r.done, dev: r.is_dev, fromBank: !!r.from_bank,
    kind: r.kind || "link", free: r.free ?? null, claimM: r.claim_months ?? null, note: r.note || "",
  }));
}
export async function shareRef(offerId, code) {
  code = String(code).trim().slice(0, 300);
  const old = C.myRefs[offerId];
  const row = old
    ? check(await sb.from("ref_links").update({ code }).eq("id", old.id).select("id, code").single())
    : check(await sb.from("ref_links").insert({ offer_id: offerId, code }).select("id, code").single());
  C.myRefs[offerId] = row; writeCache();
  return row;
}
/* ---------- Werbelinks je Bank (Portfolio, Migration 0007) ----------
   Fehlt die Tabelle noch (0007 nicht ausgeführt), bleibt das Portfolio einfach leer. */
export let HAS_BANKREFS = true;
async function loadBankRefs(u) {
  if (!u) return;
  const r = await sb.from("bank_refs").select("*").eq("user_id", u.id);
  if (r.error) { HAS_BANKREFS = false; C.bankRefs = {}; return; }
  HAS_BANKREFS = true;
  C.bankRefs = {}; r.data.forEach((x) => { C.bankRefs[bankKey(x.bank)] = { ...x, codes: [] }; });
  if (!HAS_KINDS) return;
  // Freie Plätze und Zähler je Bank, dazu mein Link-Register
  const [st, cd] = await Promise.all([
    sb.rpc("bank_refs_of", { p_user: u.id }),
    sb.from("bank_ref_codes").select("id, bank, code, given_to, given_at").eq("user_id", u.id).order("pos"),
  ]);
  (st.data || []).forEach((x) => { const b = C.bankRefs[bankKey(x.bank)]; if (b) Object.assign(b, { free: x.free ?? null, used: x.used || 0 }); });
  const names = await namesFor((cd.data || []).map((x) => x.given_to).filter(Boolean));
  (cd.data || []).forEach((x) => {
    const b = C.bankRefs[bankKey(x.bank)];
    if (b) b.codes.push({ id: x.id, code: x.code, to: x.given_to ? names[x.given_to] || "Jemand" : "", at: String(x.given_at || "").slice(0, 10) });
  });
}
/* ---------- Werben pausieren (Migration 0014) ----------
   Fehlt die Tabelle noch, pausiert nichts. */
export let HAS_PAUSE = false;
export let HAS_CANCELURL = false;
export let HAS_REFCODE = false;
async function loadPauses(u) {
  const r = await sb.from("ref_pauses").select("id, bank, pause_from").eq("user_id", u.id);
  HAS_PAUSE = !r.error;
  C.pauses = {}; (r.data || []).forEach((x) => { C.pauses[bankKey(x.bank)] = { id: x.id, bank: x.bank, from: String(x.pause_from).slice(0, 10) }; });
}
/** Ab diesem Tag (ISO) meine Links für diese Bank niemandem mehr anbieten; "" hebt die Pause auf. */
export async function setPause(bank, from) {
  const u = currentUser();
  if (!HAS_PAUSE || !u) return;
  const k = bankKey(bank), old = C.pauses[k];
  if (!from) { if (old) { check(await sb.from("ref_pauses").delete().eq("id", old.id)); delete C.pauses[k]; } }
  else if (old) { if (old.from !== from) { check(await sb.from("ref_pauses").update({ pause_from: from }).eq("id", old.id)); old.from = from; } }
  else { const row = check(await sb.from("ref_pauses").insert({ bank: bankName(bank).slice(0, 80), pause_from: from }).select("id").single()); C.pauses[k] = { id: row.id, bank, from }; }
  writeCache();
}
/** Werbelink für eine Bank speichern (neu oder ändern). f: {code, own_kind, own_max, own_period, ext_used} */
export async function saveBankRef(bank, f) {
  if (typeof f === "string") f = { code: f };
  const k = bankKey(bank), old = C.bankRefs[k];
  const v = { code: String(f.code || "").trim().slice(0, 300) };
  if (HAS_KINDS) {
    if ("own_kind" in f) v.own_kind = KINDS.includes(f.own_kind) ? f.own_kind : null;
    if ("own_max" in f) v.own_max = f.own_max === "" || f.own_max === null || isNaN(Number(f.own_max)) ? null : Math.max(0, Math.min(1000, Math.round(Number(f.own_max))));
    if ("own_period" in f) v.own_period = PERIODS.includes(f.own_period) ? f.own_period : "jahr";
    if ("ext_used" in f) v.ext_used = Math.max(0, Math.min(1000, Math.round(Number(f.ext_used) || 0)));
  }
  if (old) check(await sb.from("bank_refs").update(v).eq("id", old.id));
  else check(await sb.from("bank_refs").insert({ bank: bankName(bank).slice(0, 80), ...v }));
  await loadBankRefs(currentUser());
  writeCache();
  return C.bankRefs[k];
}
export async function deleteBankRef(bank) {
  const k = bankKey(bank), old = C.bankRefs[k];
  if (!old) return;
  check(await sb.from("bank_refs").delete().eq("id", old.id));
  delete C.bankRefs[k];
  // Links, die daraus für Aktionen entstanden sind, löscht die Datenbank mit
  Object.keys(C.myRefs).forEach((oid) => {
    const o = C.pool.find((p) => p.id === oid);
    if (C.myRefs[oid].fromBank && o && bankKey(o.bank) === k) delete C.myRefs[oid];
  });
  writeCache();
}
/** Werbelink-Portfolio einer Person (Freunde, ich selbst, Prämio-Team). Leer, wenn nicht sichtbar. */
/** Profil-Übersicht (Migration 0022): insgesamt verdient, geschafft, geworben. Nur für mich und Freunde; sonst oder vorher null. */
export async function personStats(userId) {
  if (!currentUser() || !userId) return null;
  const r = await sb.rpc("person_stats", { p_user: userId });
  const x = !r.error && Array.isArray(r.data) ? r.data[0] : null;
  return x ? { amount: Number(x.amount) || 0, done: Number(x.done) || 0, recruited: Number(x.recruited) || 0 } : null;
}
export async function bankRefsOf(userId) {
  if (!HAS_BANKREFS) return [];
  if (HAS_KINDS) {
    const k = await sb.rpc("bank_refs_of", { p_user: userId });
    if (!k.error) return k.data.map((x) => ({ bank: x.bank, code: x.code, kind: x.kind, free: x.free ?? null, max: x.max_n ?? null, period: x.period, note: x.note || "" }));
  }
  const r = await sb.from("bank_refs").select("bank, code").eq("user_id", userId).order("bank");
  if (r.error) return [];
  return r.data;
}

export async function unshareRef(offerId) {
  const r = C.myRefs[offerId];
  if (!r) return;
  check(await sb.from("ref_links").delete().eq("id", r.id));
  delete C.myRefs[offerId]; writeCache();
}
/** Diesen Werbelink für meine Aktion nutzen (null = keinen). */
export async function useRef(offerId, refId) {
  const u = currentUser();
  if (!u) return;
  if (!refId) { check(await sb.from("ref_uses").delete().eq("user_id", u.id).eq("offer_id", offerId)); return; }
  const upd = check(await sb.from("ref_uses").update({ ref_id: refId }).eq("user_id", u.id).eq("offer_id", offerId).select("offer_id"));
  if (!upd || !upd.length) check(await sb.from("ref_uses").insert({ offer_id: offerId, ref_id: refId }));
  // Bei Einzel-Links teilt die Datenbank beim Wählen einen Link zu: den zurückgeben
  if (HAS_KINDS) return check(await sb.rpc("ref_my_code", { p_offer: offerId })) || "";
}

/* ---------- Hilfe-Chat ---------- */
const nameCache = {};
async function namesFor(ids) {
  const miss = [...new Set(ids)].filter((id) => id && !nameCache[id]);
  if (miss.length) {
    const rows = check(await sb.from("profiles").select("id, first_name, last_name, color, is_admin").in("id", miss.slice(0, 200)));
    rows.forEach((p) => { nameCache[p.id] = personName(p); });
  }
  const out = {};
  ids.forEach((id) => { if (nameCache[id]) out[id] = nameCache[id]; });
  return out;
}
/* Chat ohne Aktion („Anderes Thema“): in der Datenbank ist offer_id dann leer. */
export const OTHER = "sonst";
export async function messages(offerId, scope) {
  const u = currentUser();
  let q = sb.from("messages").select("id, user_id, body, created_at").eq("scope", scope);
  q = offerId === OTHER ? q.is("offer_id", null) : q.eq("offer_id", offerId);
  const rows = check(await q
    .order("created_at", { ascending: true }).limit(300));
  const names = await namesFor(rows.map((r) => r.user_id));
  const th = rows.length ? check(await sb.from("message_thanks").select("message_id").eq("user_id", u.id).in("message_id", rows.map((r) => r.id))) : [];
  const liked = {}; th.forEach((t) => { liked[t.message_id] = true; });
  return rows.map((r) => ({ id: r.id, u: r.user_id, mine: r.user_id === u.id, name: names[r.user_id] || "Gelöschtes Konto", x: r.body, t: r.created_at, liked: !!liked[r.id] }));
}
export async function sendMessage(offerId, scope, body) {
  check(await sb.from("messages").insert({ offer_id: offerId === OTHER ? null : offerId, scope, body: String(body).trim().slice(0, 2000) }));
}
export async function deleteMessage(id) { check(await sb.from("messages").delete().eq("id", id)); }
export async function thank(messageId) {
  const r = await sb.from("message_thanks").insert({ message_id: messageId });
  if (r.error && r.error.code !== "23505") throw r.error;
}
/** Anzahl Beiträge je Aktion (für die Übersicht). */
export async function messageCounts(scope) {
  const rows = check(await sb.from("messages").select("offer_id").eq("scope", scope).limit(2000));
  const n = {}; rows.forEach((r) => { const k = r.offer_id || OTHER; n[k] = (n[k] || 0) + 1; });
  return n;
}

/* ---------- Nachrichten an den Admin ---------- */
export async function sendReport(offerId, category, body) {
  check(await sb.from("reports").insert({ offer_id: offerId || null, category: String(category).slice(0, 80), body: String(body).trim().slice(0, 2000) }));
}
export async function openReports() {
  const rows = check(await sb.from("reports").select("*").eq("done", false).order("created_at").limit(100));
  const names = await namesFor(rows.map((r) => r.user_id).filter(Boolean));
  return rows.map((r) => ({ id: r.id, oid: r.offer_id, cat: r.category, x: r.body, t: r.created_at, name: names[r.user_id] || "Gelöschtes Konto" }));
}
export async function reportDone(id) { check(await sb.from("reports").update({ done: true }).eq("id", id)); }
