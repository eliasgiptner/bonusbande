/* Kern der Edge Function "push": Warteschlange holen und an die Geräte schicken.
   Als einfaches JavaScript ohne Deno-Besonderheiten, damit die Tests (vitest) es prüfen können.

   rpc(name, args)  ruft eine Datenbank-Funktion auf (push_take, push_set_keys, push_gone)
   webpush          die Bibliothek "web-push"
   key              das cron_key aus push_config; ohne das verweigert die Datenbank alles
   options          nur für Tests (eigenes Zertifikat des lokalen Test-Servers) */
export async function run({ key, rpc, webpush, subject, options }) {
  let job = (await rpc("push_take", { p_key: key })) || {};
  let items = job.items || [];
  if (!job.public_key) {
    /* Erster Lauf: Schlüsselpaar erzeugen und in der Datenbank ablegen.
       Steht dort schon eins (zweiter Lauf gleichzeitig), gilt das gespeicherte. */
    const k = webpush.generateVAPIDKeys();
    await rpc("push_set_keys", { p_key: key, p_public: k.publicKey, p_private: k.privateKey });
    job = (await rpc("push_take", { p_key: key })) || {};
    items = items.concat(job.items || []);
  }
  webpush.setVapidDetails(subject, job.public_key, job.private_key);
  const gone = [];
  let sent = 0, failed = 0;
  for (const it of items) {
    const payload = JSON.stringify({ title: it.title, body: it.body, url: it.url || "/", tag: it.tag });
    for (const s of it.subs || []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, Object.assign({ TTL: 86400 }, options));
        sent++;
      } catch (e) {
        /* 404/410: Das Gerät hat die Benachrichtigungen abbestellt oder die App gelöscht */
        if (e && (e.statusCode === 404 || e.statusCode === 410)) gone.push(s.endpoint);
        else failed++;
      }
    }
  }
  if (gone.length) await rpc("push_gone", { p_key: key, p_endpoints: gone });
  return { sent, failed, gone: gone.length };
}
