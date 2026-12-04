/* Edge Function "push": echter Versand mit der Bibliothek web-push an einen lokalen Push-Dienst. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import https from "node:https";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import webpush from "web-push";
import { run } from "../../supabase/functions/push/send.js";

let srv, base, agent;
const hits = [];
beforeAll(async () => {
  /* Selbst unterschriebenes Zertifikat nur für diesen lokalen Test-Server */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "push-test-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
    "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", path.join(dir, "k.pem"), "-out", path.join(dir, "c.pem")], { stdio: "ignore" });
  const cert = fs.readFileSync(path.join(dir, "c.pem"));
  agent = new https.Agent({ ca: cert });
  srv = https.createServer({ key: fs.readFileSync(path.join(dir, "k.pem")), cert }, (req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      hits.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.statusCode = req.url === "/weg" ? 410 : req.url === "/kaputt" ? 500 : 201;
      res.end();
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  base = "https://127.0.0.1:" + srv.address().port;
});
afterAll(() => srv.close());

/* Ein Gerät mit echtem Schlüsselpaar, wie es der Browser erzeugt */
function device(path) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { endpoint: base + path, p256dh: ecdh.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
}

function fakeDb(items) {
  const db = { pub: null, priv: null, items, calls: [] };
  db.rpc = async (fn, a) => {
    db.calls.push([fn, a]);
    if (a.p_key !== "geheim") throw new Error("nicht erlaubt");
    if (fn === "push_set_keys") { if (!db.pub) { db.pub = a.p_public; db.priv = a.p_private; } return null; }
    if (fn === "push_take") { const it = db.items; db.items = []; return { public_key: db.pub, private_key: db.priv, items: it }; }
    if (fn === "push_gone") { db.gone = a.p_endpoints; return null; }
  };
  return db;
}

describe("Push-Versand", () => {
  it("erzeugt beim ersten Lauf Schlüssel, verschickt verschlüsselt und räumt abgemeldete Geräte auf", async () => {
    const db = fakeDb([
      { tag: "t1", title: "Neue Antwort", body: "Cara: Hallo", url: "/?tab=com", subs: [device("/ok"), device("/weg")] },
      { tag: "t2", title: "ING", body: "Frist", url: "/", subs: [device("/kaputt")] },
    ]);
    const r = await run({ key: "geheim", rpc: db.rpc, webpush, subject: "https://example.org", options: { agent } });
    expect(r).toEqual({ sent: 1, failed: 1, gone: 1 });
    expect(db.pub).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    expect(db.gone).toEqual([base + "/weg"]);
    const ok = hits.find((h) => h.url === "/ok");
    expect(ok.headers["content-encoding"]).toBe("aes128gcm");
    expect(ok.headers.authorization).toMatch(/^vapid t=.+, k=/);
    expect(ok.headers.authorization).toContain(db.pub);
    expect(ok.body.toString()).not.toContain("Hallo"); // Inhalt ist verschlüsselt
  });

  it("nimmt vorhandene Schlüssel und erzeugt keine neuen", async () => {
    const k = webpush.generateVAPIDKeys();
    const db = fakeDb([]);
    db.pub = k.publicKey; db.priv = k.privateKey;
    const r = await run({ key: "geheim", rpc: db.rpc, webpush, subject: "https://example.org" });
    expect(r.sent).toBe(0);
    expect(db.calls.map((c) => c[0])).toEqual(["push_take"]);
  });
});
