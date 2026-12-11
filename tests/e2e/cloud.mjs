/* Abgleich-Test gegen die echte Supabase-Datenbank: zwei Geräte, ein Konto.
   Legt ein Test-Konto an und löscht es am Ende wieder.
   Aufruf: npm run build && node tests/e2e/cloud.mjs */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4176, URL0 = `http://localhost:${PORT}/`;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => { if (String(d).includes(String(PORT))) res(); });
  server.on("exit", () => rej(new Error("Server nicht gestartet")));
  setTimeout(() => rej(new Error("Server-Timeout")), 20000);
});

let failed = false;
function ok(c, m) { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) failed = true; }
/* Beim ersten Start kommt zuerst die Anmeldung */
async function skipIntro(pg) {
  await pg.waitForSelector("#ob:not(.hide) #aem", { timeout: 15000 });
}
/* Nach dem Anlegen eines Kontos kommt die Einführung: einmal ganz durchgehen (Video durchtippen) */
async function introWeg(pg) {
  const n = pg.locator('#ob [data-a="intronext"]');
  await n.waitFor({ timeout: 15000 });
  await n.click();
  const b = await pg.locator("#ob .ivid").boundingBox();
  for (let i = 0; i < 12; i++) await pg.mouse.click(b.x + b.width - 20, b.y + 100);
  await pg.waitForSelector('#ob .btns:not(.wait) [data-a="intronext"]', { timeout: 9000 });
  for (let i = 0; i < 3; i++) await pg.click('#ob [data-a="intronext"]');
}
const email = `test-${Date.now()}@praemio-test.de`, pw = "Test-Passwort-123";
const errors = [];
console.log("Test-Konto:", email);

async function device(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(URL0);
  await skipIntro(page);
  return { ctx, page };
}
/* Eigene Aktion eintragen (unabhängig davon, was gerade im Pool steht) */
async function addCustom(page, bank) {
  await page.click('nav [data-v="todo"]');
  await page.click('#p-todo [data-a="offers"]');
  await page.click('#sheet [data-a="custom"]');
  await page.fill('#sheet [data-f="bank"]', bank);
  await page.click('#sheet [data-a="save"]');
  await page.waitForTimeout(300);
}
async function itemCount(page) { await page.click('nav [data-v="todo"]'); return page.locator("#p-todo .it").count(); }
async function waitSynced(page) {
  await page.waitForFunction(() => {
    const s = JSON.parse(localStorage.getItem("praemien-planer-v2") || "{}");
    return s._sync && s._sync.version > 0 && !s._sync.dirty;
  }, null, { timeout: 15000 });
}

/* Test-Konto auf jeden Fall wieder löschen, auch wenn der Test abbricht */
async function cleanup(e, p) {
  const H = { apikey: "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY", "content-type": "application/json" };
  const r = await fetch("https://hykncuqwyactxyailrbi.supabase.co/auth/v1/token?grant_type=password", { method: "POST", headers: H, body: JSON.stringify({ email: e, password: p }) });
  if (r.status !== 200) return false;
  const t = (await r.json()).access_token;
  const d = await fetch("https://hykncuqwyactxyailrbi.supabase.co/rest/v1/rpc/delete_my_account", { method: "POST", headers: { ...H, authorization: "Bearer " + t }, body: "{}" });
  return d.ok;
}
if (process.argv[2] === "--cleanup") { console.log("Aufgeräumt:", await cleanup(process.argv[3], pw)); process.exit(0); }

const browser = await chromium.launch();
let A;
try {
  console.log("Gerät A: Konto anlegen");
  A = await device(browser);
  await A.page.fill("#aem", email);
  await A.page.fill("#apw", pw);
  await A.page.click("#abtn");
  await introWeg(A.page);
  await A.page.waitForSelector("#obf", { timeout: 15000 }).catch(() => {});
  const aerr = await A.page.locator("#aerr").textContent().catch(() => "");
  ok(await A.page.locator("#obf").count() === 1, "Konto angelegt, weiter zum Profil" + (aerr ? " (" + aerr + ")" : ""));
  await A.page.fill("#obf", "Test");
  await A.page.fill("#obl", "Gerät " + email.slice(5, 18)); // eindeutig, Namen gibt es nur einmal
  await A.page.fill("#obbd", "2000-01-01");
  for (let i = 0; i < 5; i++) await A.page.click('[data-a="obnext"]');
  await A.page.click('[data-a="obdone"]');
  await addCustom(A.page, "Bank A");
  ok(await itemCount(A.page) === 1, "Aktion auf Gerät A angelegt");
  await waitSynced(A.page);
  ok(true, "Gerät A hat hochgeladen");

  const prof = await A.page.evaluate(async () => {
    const a = JSON.parse(localStorage.getItem("praemio-auth"));
    const r = await fetch("https://hykncuqwyactxyailrbi.supabase.co/rest/v1/profiles?select=first_name,last_name,is_admin&id=eq." + a.user.id, {
      headers: { apikey: "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY", authorization: "Bearer " + a.access_token } });
    return r.json();
  });
  ok(prof.length === 1 && prof[0].first_name === "Test" && prof[0].is_admin === false, "Öffentliches Profil mit Namen angelegt, kein Admin");

  console.log("Gerät B: anmelden");
  const B = await device(browser);
  await B.page.click('[data-a="authm"][data-v="in"]');
  await B.page.fill("#aem", email);
  await B.page.fill("#apw", pw);
  await B.page.click("#abtn");
  await B.page.waitForSelector("#ob", { state: "detached", timeout: 15000 }).catch(() => {});
  ok(await B.page.locator("#ob").count() === 0, "Einrichtung wird übersprungen, Profil kommt aus dem Konto");
  ok(await itemCount(B.page) === 1, "Aktion von Gerät A ist auf Gerät B da");

  console.log("Gerät B ändert, Gerät A holt ab");
  await addCustom(B.page, "Bank B");
  await waitSynced(B.page);
  await A.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await A.page.waitForTimeout(2500);
  ok(await itemCount(A.page) === 2, "Gerät A sieht die neue Aktion von Gerät B");

  console.log("Fremder Zugriff");
  const leak = await B.page.evaluate(async () => {
    const r = await fetch("https://hykncuqwyactxyailrbi.supabase.co/rest/v1/user_state?select=user_id", {
      headers: { apikey: "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY" } });
    return r.status === 200 ? (await r.json()).length : -1;
  });
  ok(leak <= 0, "Ohne Anmeldung sind keine privaten Daten abrufbar");

  console.log("Konto löschen");
  await B.ctx.close();
  await A.page.click('nav [data-v="acc"]');
  await A.page.click('#p-acc [data-a="settings"]');
  await A.page.click('#sheet [data-a="delacc"]');
  await A.page.fill("#dpw", pw);
  await A.page.click('#sheet [data-a="dodelacc"]');
  await skipIntro(A.page);
  ok(await A.page.locator("#aem").count() === 1, "Nach dem Löschen startet die App neu ohne Daten");
  const again = await A.page.evaluate(async ([e, p]) => {
    const r = await fetch("https://hykncuqwyactxyailrbi.supabase.co/auth/v1/token?grant_type=password", {
      method: "POST", headers: { apikey: "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY", "content-type": "application/json" },
      body: JSON.stringify({ email: e, password: p }) });
    return r.status;
  }, [email, pw]);
  ok(again === 400, "Gelöschtes Konto kann sich nicht mehr anmelden");
  ok(errors.length === 0, "Keine JavaScript-Fehler" + (errors.length ? ": " + errors.join(" | ") : ""));
} catch (e) {
  failed = true;
  console.log("Abbruch:", e.message.split("\n")[0]);
} finally {
  if (failed) await cleanup(email, pw).catch((e) => console.log("Test-Konto bitte im Supabase-Dashboard löschen:", email, e.message));
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
