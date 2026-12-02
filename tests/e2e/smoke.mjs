/* Rauchtest: gebaute App starten und die wichtigsten Wege durchklicken.
   Aufruf: npm run build && npm run test:e2e  (braucht Playwright mit Chromium) */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4174, URL0 = `http://localhost:${PORT}/`;
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => { if (String(d).includes(String(PORT))) res(); });
  server.on("exit", () => rej(new Error("Server nicht gestartet")));
  setTimeout(() => rej(new Error("Server-Timeout")), 20000);
});

const errors = [];
let failed = false;
function ok(cond, msg) { console.log((cond ? "  ✓ " : "  ✗ ") + msg); if (!cond) failed = true; }

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(URL0);
  console.log("Einrichtung");
  await page.waitForSelector("#ob:not(.hide) .obh");
  ok((await page.textContent(".obh")).includes("Prämio"), "Willkommen-Seite erscheint");
  ok(await page.locator("#aem").count() === 1, "Konto-Schritt mit E-Mail-Feld");
  await page.click('[data-a="obnext"]');
  await page.click('[data-a="obnext"]');
  ok((await page.textContent("#oberr")).length > 0, "Ohne Namen geht es nicht weiter");
  await page.fill("#obf", "Test");
  await page.fill("#obl", "Person");
  await page.fill("#obbd", "2000-01-01");
  for (let i = 0; i < 4; i++) await page.click('[data-a="obnext"]');
  await page.click('[data-a="obdone"]');
  await page.waitForSelector("#ob", { state: "detached" });
  ok(true, "Einrichtung abgeschlossen");

  console.log("Aktion starten");
  await page.click('nav [data-v="todo"]');
  const before = await page.locator("#p-todo .it").count();
  await page.click('[data-a="menu"]');
  await page.click('#sheet [data-a="offers"]');
  await page.locator('#sheet [data-a="offer"]').first().click();
  const start = page.locator('#sheet [data-a="choose"]');
  ok(await start.isEnabled(), "Erste Aktion ist startbar");
  await start.click();
  await page.waitForTimeout(300);
  if (await page.locator('#ov:not(.hide)').count()) await page.locator('#sheet [data-a="close"]').first().click().catch(() => {});
  await page.click('nav [data-v="todo"]');
  const after = await page.locator("#p-todo .it").count();
  ok(after === before + 1, `Neue Aktion in der Liste (${before} → ${after})`);

  console.log("Speichern und Neuladen");
  await page.reload();
  await page.click('nav [data-v="todo"]');
  ok(await page.locator("#p-todo .it").count() === after, "Aktion ist nach Neuladen noch da");
  ok(await page.locator("#ob:not(.hide)").count() === 0, "Einrichtung kommt nicht erneut");

  console.log("Alle Tabs");
  for (const t of ["cal", "com", "acc", "todo"]) {
    await page.click(`nav [data-v="${t}"]`);
    ok(await page.locator(`#p-${t}:not(.hide)`).count() === 1, `Tab ${t} öffnet`);
  }

  console.log("Kaputter Speicher");
  await page.evaluate(() => localStorage.setItem("praemien-planer-v2", "{kaputt"));
  await page.reload();
  const keys = await page.evaluate(() => Object.keys(localStorage));
  ok(keys.some((k) => k.startsWith("praemien-planer-v2-kaputt-")), "Beschädigte Daten werden beiseitegelegt statt überschrieben");

  console.log("Offline");
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  const swReady = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
  if (!swReady) { await page.reload(); await page.waitForTimeout(1500); }
  await ctx.setOffline(true);
  await page.reload();
  ok(await page.locator("nav button").count() >= 4, "App öffnet ohne Internet");
  await ctx.setOffline(false);

  const manifest = await page.evaluate(async () => {
    const l = document.querySelector('link[rel="manifest"]');
    return l ? (await fetch(l.href)).json() : null;
  });
  ok(manifest && manifest.name === "Prämio" && manifest.icons.length >= 3, "Manifest zum Installieren vorhanden");

  ok(errors.length === 0, "Keine JavaScript-Fehler" + (errors.length ? ": " + errors.join(" | ") : ""));
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
