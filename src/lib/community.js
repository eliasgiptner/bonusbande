/* Community-Daten aus Supabase: Aktionen-Pool, Zinsen, Freunde, Ranking,
   Werbelinks, Hilfe-Chat und Nachrichten an den Admin.
   Was jemand sehen und ändern darf, entscheidet die Datenbank
   (supabase/migrations/0002_community.sql). Die App zeigt nur an.
   Pool und Zinsen werden lokal zwischengespeichert, damit die App offline startet. */
import { sb, currentUser } from "./cloud.js";
import { bankKey, bankName } from "./banks.js";

const CACHE = "praemio-cache-v1";

/** Zwischenspeicher. Wird beim Start aus localStorage gefüllt und dann aus der Cloud aktualisiert. */
export const C = {
  pool: [],        // freigegebene Aktionen (+ eigene Meldungen)
  rates: [],       // Tagesgeld-Zinsen
  people: [],      // Freunde, Anfragen an mich, meine Anfragen
  ranking: [],     // ich + Freunde, laufender Monat
  done: {},        // offer_id -> true: von mir als geschafft gemeldet
  myRefs: {},      // offer_id -> {id, code}: meine geteilten Werbelinks
  bankRefs: {},    // bankKey -> {id, bank, code}: meine Werbelinks je Bank (Portfolio)
  admin: false,
  loaded: false,   // true, sobald einmal aus der Cloud geladen wurde
};

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    if (c && Array.isArray(c.pool)) { C.pool = c.pool; C.rates = c.rates || []; }
    if (c && c.uid && currentUser() && c.uid === currentUser().id) {
      C.people = c.people || []; C.ranking = c.ranking || []; C.done = c.done || {}; C.myRefs = c.myRefs || {}; C.bankRefs = c.bankRefs || {}; C.admin = !!c.admin;
    }
  } catch (e) { /* Cache ist nur eine Beschleunigung */ }
}
function writeCache() {
  const u = currentUser();
  try {
    localStorage.setItem(CACHE, JSON.stringify({
      pool: C.pool, rates: C.rates, uid: u ? u.id : null,
      people: u ? C.people : [], ranking: u ? C.ranking : [], done: u ? C.done : {}, myRefs: u ? C.myRefs : {}, bankRefs: u ? C.bankRefs : {}, admin: u ? C.admin : false,
    }));
  } catch (e) { /* voll oder privat: egal */ }
}
export function clearCache() {
  C.people = []; C.ranking = []; C.done = {}; C.myRefs = {}; C.bankRefs = {}; C.admin = false;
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
  };
}
/* Gibt es die Fristen-Spalten schon (0006_fristen.sql gelaufen)? Sonst lässt die App sie beim Speichern weg. */
let HAS_FRISTEN = true;
export function offerToDb(o) {
  const n = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const opt = (v, max) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? null : n(v, 0, max));
  const fr = !HAS_FRISTEN ? {} : {
    cond_months: opt(o.condM, 60), cond_until: o.condUntil || null,
    payout_months: opt(o.payM, 60), payout_date: o.payDate || null, keep_months: opt(o.keepM, 120),
  };
  return {
    ...fr,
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
  const [o, r] = await Promise.all([
    sb.from("offers").select("*").order("amount", { ascending: false }).limit(500),
    sb.from("rates").select("*").order("rate", { ascending: false }).limit(200),
  ]);
  const rows = check(o);
  if (rows.length) HAS_FRISTEN = "cond_months" in rows[0];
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
  await loadBankRefs(u);
  C.loaded = true;
  writeCache();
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
export async function refChoices(offerId) {
  const rows = check(await sb.rpc("ref_choices", { p_offer: offerId }));
  const u = currentUser(), ids = rows.map((r) => r.user_id);
  const names = await namesFor(ids);
  return rows.filter((r) => r.user_id !== u.id).map((r) => ({
    id: r.ref_id, user: r.user_id, name: names[r.user_id] || "Unbekannt", code: r.code, used: r.used, count: r.done, dev: r.is_dev, fromBank: !!r.from_bank,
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
  const r = await sb.from("bank_refs").select("id, bank, code").eq("user_id", u.id);
  if (r.error) { HAS_BANKREFS = false; C.bankRefs = {}; return; }
  HAS_BANKREFS = true;
  C.bankRefs = {}; r.data.forEach((x) => { C.bankRefs[bankKey(x.bank)] = x; });
}
/** Werbelink für eine Bank speichern (neu oder ändern). */
export async function saveBankRef(bank, code) {
  const k = bankKey(bank), old = C.bankRefs[k];
  code = String(code).trim().slice(0, 300);
  const row = old
    ? check(await sb.from("bank_refs").update({ code }).eq("id", old.id).select("id, bank, code").single())
    : check(await sb.from("bank_refs").insert({ bank: bankName(bank).slice(0, 80), code }).select("id, bank, code").single());
  C.bankRefs[k] = row; writeCache();
  return row;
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
export async function bankRefsOf(userId) {
  if (!HAS_BANKREFS) return [];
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
  if (upd && upd.length) return;
  check(await sb.from("ref_uses").insert({ offer_id: offerId, ref_id: refId }));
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
