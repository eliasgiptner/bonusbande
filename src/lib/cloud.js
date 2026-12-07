/* Konto und Abgleich mit Supabase.
   Die App bleibt "offline zuerst": Alles wird sofort lokal gespeichert und,
   wenn jemand angemeldet ist, kurz danach in die Cloud geschoben. */
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

/* Kommt jemand über den Link aus der "Passwort vergessen"-Mail, steht das im Adress-Hash.
   Muss vor createClient gelesen werden, weil Supabase den Hash danach entfernt. */
const HASH = typeof location !== "undefined" ? location.hash : "";
export const RECOVERY = /type=recovery/.test(HASH);
export const LINK_ERROR = (/error_description=([^&]+)/.exec(HASH) || [])[1] ? decodeURIComponent(/error_description=([^&]+)/.exec(HASH)[1].replace(/\+/g, " ")) : "";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "praemio-auth" },
});

/** Diese Teile des App-Zustands gehören der Person und werden synchronisiert. */
export const PRIVATE_KEYS = ["profile", "items", "known", "used", "wp", "pr", "wpAsk"];

export function pickPrivate(S) {
  const d = {};
  PRIVATE_KEYS.forEach((k) => { if (S[k] !== undefined) d[k] = S[k]; });
  return d;
}

let user = null;
export function currentUser() { return user; }

/** Fehlermeldungen von Supabase in verständliches Deutsch übersetzen. */
export function niceError(e) {
  const m = String((e && (e.message || e.error_description)) || e || "");
  if (/^Konto angelegt/.test(m)) return m;
  /* Eigene Meldungen der Datenbank (z. B. Spam-Bremse) sind schon verständlich formuliert */
  if (e && e.code === "P0001") return m;
  if (/invalid login credentials/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
  if (/already registered|already been registered|user_already_exists/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Melde dich stattdessen an.";
  if (/password.*(at least|short|6)/i.test(m)) return "Das Passwort braucht mindestens 8 Zeichen.";
  if (/weak/i.test(m)) return "Das Passwort ist zu leicht zu erraten. Nimm ein längeres.";
  if (/email.*not.*confirmed/i.test(m)) return "Diese E-Mail ist noch nicht bestätigt.";
  if (/invalid.*email|email.*invalid|validate email/i.test(m)) return "Bitte gib eine gültige E-Mail-Adresse ein.";
  if (/same.*password|different from the old/i.test(m)) return "Das neue Passwort muss sich vom alten unterscheiden.";
  if (/expired|invalid.*(token|link)|otp/i.test(m)) return "Der Link ist abgelaufen oder wurde schon benutzt. Fordere einfach einen neuen an.";
  if (/row-level security|permission denied|42501/i.test(m)) return "Das darfst du leider nicht.";
  if (/rate limit|too many/i.test(m)) return "Zu viele Versuche. Warte kurz und probier es dann noch einmal.";
  if (/fetch|network|failed to fetch|load failed/i.test(m)) return "Keine Verbindung zum Server. Bist du online?";
  return "Das hat nicht geklappt: " + m;
}

/** Beim Start: gespeicherte Anmeldung übernehmen und Änderungen am Login melden. */
export async function initAuth(onChange) {
  try {
    const { data } = await sb.auth.getSession();
    user = (data.session && data.session.user) || null;
  } catch (e) { user = null; }
  sb.auth.onAuthStateChange((event, session) => {
    const next = (session && session.user) || null;
    const changed = (next && next.id) !== (user && user.id);
    user = next;
    if (changed && onChange) onChange(event);
  });
  return user;
}

export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) {
    throw new Error("Konto angelegt, aber die E-Mail muss erst bestätigt werden. (Im Supabase-Dashboard „Confirm email“ ausschalten.)");
  }
  user = data.user;
  return user;
}

export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  user = data.user;
  return user;
}

/** Mail mit Link zum Zurücksetzen schicken. Verrät absichtlich nicht, ob es das Konto gibt. */
export async function resetPassword(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/" });
  if (error && !/not found|user/i.test(error.message)) throw error;
}

export async function changePassword(password) {
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  await sb.auth.signOut();
  user = null;
}

export async function deleteAccount() {
  const { error } = await sb.rpc("delete_my_account");
  if (error) throw error;
  await sb.auth.signOut();
  user = null;
}

/** Fehler, wenn es den Namen bei Prämio schon gibt (Datenbank-Regel aus 0004). */
export class NameTaken extends Error { constructor() { super("Diesen Namen gibt es bei Prämio schon."); this.nameTaken = true; } }
const isTaken = (e) => e && /NAME_VERGEBEN/.test(e.message || "");

/** Ist der Name noch frei? Ohne Anmeldung oder ohne Verbindung: true (die Datenbank prüft beim Speichern ohnehin). */
export async function nameFree(first, last) {
  if (!user) return true;
  const { data, error } = await sb.rpc("name_free", { p_first: String(first || ""), p_last: String(last || "") });
  if (error) { console.warn("name_free", error); return true; }
  return data !== false;
}

/** Öffentliches Profil (nur Name) anlegen oder aktualisieren. */
export async function saveProfile(first, last) {
  if (!user) return;
  const names = { first_name: String(first || "").slice(0, 50), last_name: String(last || "").slice(0, 50) };
  /* Erst ändern; gibt es noch kein Profil, anlegen. (Ein "upsert" würde auch die ID
     neu schreiben, und das verbieten die Zugriffsregeln absichtlich.) */
  const { data, error } = await sb.from("profiles").update(names).eq("id", user.id).select("id");
  if (isTaken(error)) throw new NameTaken();
  if (error) throw error;
  if (data && data.length) return;
  const ins = await sb.from("profiles").insert({ id: user.id, ...names });
  if (isTaken(ins.error)) throw new NameTaken();
  if (ins.error && ins.error.code !== "23505") throw ins.error;
}

/** Privaten Stand aus der Cloud holen. null = noch nichts gespeichert. */
export async function pull() {
  if (!user) return null;
  const { data, error } = await sb.from("user_state").select("data, version").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Privaten Stand hochladen. Schreibt nur, wenn die Cloud noch auf dem Stand
 * "version" ist. Gibt {ok, version} zurück oder {conflict:true}, wenn ein anderes
 * Gerät dazwischen gespeichert hat.
 */
export async function push(data, version) {
  if (!user) return { ok: false };
  if (!version) {
    const { error } = await sb.from("user_state").insert({ user_id: user.id, data, version: 1 });
    if (error) {
      if (error.code === "23505") return { conflict: true };
      throw error;
    }
    return { ok: true, version: 1 };
  }
  const { data: rows, error } = await sb.from("user_state")
    .update({ data, version: version + 1 })
    .eq("user_id", user.id).eq("version", version)
    .select("version");
  if (error) throw error;
  if (!rows || !rows.length) return { conflict: true };
  return { ok: true, version: rows[0].version };
}

/* ---------- Push-Benachrichtigungen (0005_push.sql) ---------- */
/** Öffentlicher Schlüssel für Web-Push. null, solange der Server noch nicht eingerichtet ist. */
export async function pushPublicKey() {
  const { data, error } = await sb.rpc("push_public_key");
  if (error) throw error;
  return data || null;
}
/** Dieses Gerät für das angemeldete Konto anmelden. sub = PushSubscription.toJSON() */
export async function pushSave(sub) {
  const { error } = await sb.rpc("push_subscribe", { p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth });
  if (error) throw error;
}
/** Gerät abmelden (beim Ausschalten und beim Abmelden vom Konto). */
export async function pushForget(endpoint) {
  const { error } = await sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) throw error;
}
