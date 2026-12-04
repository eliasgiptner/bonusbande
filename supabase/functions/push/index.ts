// Edge Function "push": verschickt die Push-Benachrichtigungen aus der Warteschlange.
// Wird von pg_cron aufgerufen (supabase/daten/push_zeitplan.sql) und schickt dabei das
// cron_key aus der Datenbank im Header "x-cron-key" mit. Ohne dieses Kennwort
// verweigern die Datenbank-Funktionen jeden Zugriff.
// Braucht KEINEN geheimen Schlüssel: Sie benutzt nur den öffentlichen Schlüssel der App.
import webpush from "npm:web-push@3.6.7";
import { run } from "./send.js";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "https://hykncuqwyactxyailrbi.supabase.co";
const KEY = "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY";

async function rpc(fn: string, args: unknown) {
  const r = await fetch(URL_ + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(fn + ": " + r.status + " " + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

Deno.serve(async (req) => {
  const key = req.headers.get("x-cron-key");
  if (req.method !== "POST" || !key) return new Response("nicht erlaubt", { status: 401 });
  try {
    const res = await run({ key, rpc, webpush, subject: "https://komm-zur-bonusbande.vercel.app" });
    return Response.json(res);
  } catch (e) {
    return new Response(String((e as Error).message || e), { status: 500 });
  }
});
