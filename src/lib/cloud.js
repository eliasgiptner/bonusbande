/* Konto und Abgleich mit Supabase.
   Die App bleibt "offline zuerst": Alles wird sofort lokal gespeichert und,
   wenn jemand angemeldet ist, kurz danach in die Cloud geschoben. */
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "praemio-auth" },
});

/** Diese Teile des App-Zustands gehören der Person und werden synchronisiert. */
export const PRIVATE_KEYS = ["profile", "items", "known", "used"];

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
  if (/invalid login credentials/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
  if (/already registered|already been registered|user_already_exists/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Melde dich stattdessen an.";
  if (/password.*(at least|short|6)/i.test(m)) return "Das Passwort braucht mindestens 8 Zeichen.";
  if (/weak/i.test(m)) return "Das Passwort ist zu leicht zu erraten. Nimm ein längeres.";
  if (/email.*not.*confirmed/i.test(m)) return "Diese E-Mail ist noch nicht bestätigt.";
  if (/invalid.*email|email.*invalid|validate email/i.test(m)) return "Bitte gib eine gültige E-Mail-Adresse ein.";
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

/** Öffentliches Profil (nur Name) anlegen oder aktualisieren. */
export async function saveProfile(first, last) {
  if (!user) return;
  const names = { first_name: String(first || "").slice(0, 50), last_name: String(last || "").slice(0, 50) };
  /* Erst ändern; gibt es noch kein Profil, anlegen. (Ein "upsert" würde auch die ID
     neu schreiben, und das verbieten die Zugriffsregeln absichtlich.) */
  const { data, error } = await sb.from("profiles").update(names).eq("id", user.id).select("id");
  if (error) throw error;
  if (data && data.length) return;
  const ins = await sb.from("profiles").insert({ id: user.id, ...names });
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
