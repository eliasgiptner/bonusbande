/* Rauchtest: gebaute App starten, Konto anlegen und die wichtigsten Wege durchklicken.
   Läuft gegen den lokalen Supabase-Nachbau (tests/e2e/fake-supabase.mjs) mit einer
   echten Postgres-Datenbank. Aufruf: npm run test:e2e */
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { startFakeSupabase } from "./fake-supabase.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4174, API = 54321, URL0 = `http://localhost:${PORT}/`;
execFileSync("bash", ["tests/e2e/setup-db.sh", "praemio_e2e"], { stdio: "inherit" });
const fake = await startFakeSupabase({ port: API, db: "praemio_e2e" });
await fake.sql(`insert into public.offers (bank, amount, cond, steps, step_unit, link, status, min_age, lock_months, valid_until) values
  ('Testbank', 150, '3 Monate Geldeingang ab 700 €', 3, 'Geldeingänge', 'https://example.com', 'ok', 18, 12, current_date + 60),
  ('Kartenbank', 75, 'Kreditkarte 5× nutzen', 5, 'Kartenzahlungen', '', 'ok', 18, 6, null),
  ('Ungeprüft', 999, 'noch nicht freigegeben', 0, '', '', 'review', 18, 12, null)`);
await fake.sql(`insert into public.rates (bank, rate, months, rate_after, max_amount) values ('Zinsbank', 3.2, 6, 1.0, 100000)`);

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--outDir", "dist-test"], { stdio: "pipe", env: { ...process.env, VITE_SUPABASE_URL: "http://127.0.0.1:54321" } });
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => { if (String(d).includes(String(PORT))) res(); });
  server.on("exit", () => rej(new Error("Server nicht gestartet")));
  setTimeout(() => rej(new Error("Server-Timeout")), 20000);
});

const errors = [];
let failed = false;
/* Warten, bis die App alles ins Konto hochgeladen hat, bevor der Test den Speicher von Hand ändert */
async function idle(page) { await page.waitForFunction(() => { try { const s = JSON.parse(localStorage.getItem("praemien-planer-v2")); return !!(s._sync && !s._sync.dirty); } catch (e) { return false; } }); }
function ok(cond, msg) { console.log((cond ? "  ✓ " : "  ✗ ") + msg); if (!cond) failed = true; }

/* In der Aktionsliste wischen: dir 1 = nach rechts (weiter), -1 = nach links (zurück) */
async function swipe(page, text, dir) {
  const b = await page.locator("#p-todo .swr", { hasText: text }).boundingBox();
  const x0 = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x0 + dir * i * 18, y);
  await page.mouse.up(); await page.waitForTimeout(500);
}
async function stageOf(page, bank) { return page.evaluate((b) => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === b).stage, bank); }

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && (!/Failed to load resource/.test(m.text()) || /Content Security Policy/.test(m.text()))) errors.push(m.text()); });

  await page.goto(URL0);
  console.log("Einrichtung");
  await page.waitForSelector("#ob:not(.hide) #aem");
  ok(await page.locator("#splash").count() === 0, "Beim ersten Start kein Spruch");
  ok(await page.locator("#aem").count() === 1, "Zuerst kommt die Anmeldung mit E-Mail-Feld");
  ok((await page.textContent("#ob .obstep")).includes("Schritt 1 von 11"), "Eine Schrittanzeige für die ganze Einrichtung: Anmelden ist Schritt 1 von 11");
  ok(await page.locator('#ob [data-a="forgot"]').isVisible(), "„Passwort vergessen?“ steht direkt unter den Feldern, auch bei „Neu hier“");
  await page.click('#ob [data-a="authhelp"]');
  await page.waitForSelector('#sheet a[href^="mailto:"]');
  ok((await page.getAttribute('#sheet a[href^="mailto:"]', "href")).includes("subject="), "Hilfe beim Anmelden: E-Mail ans Team ohne Konto");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.waitForSelector("#ov.hide", { state: "attached" });
  ok(!(await page.textContent("#ob")).includes("ohne Konto") && await page.locator('#ob [data-a="obnext"]').count() === 0, "Ohne Konto geht es nicht weiter");
  for (const [v, t] of [["impressum", "Impressum"], ["datenschutz", "Datenschutz"]]) {
    await page.click('#ob .legall [data-a="legal"][data-v="' + v + '"]');
    await page.waitForSelector("#sheet .legal");
    ok((await page.textContent("#sheet h1")).includes(t) && (await page.textContent("#sheet .legal")).length > 200, t + " ist schon vor dem Anmelden erreichbar");
    await page.click("#ov", { position: { x: 10, y: 10 } });
    await page.waitForSelector("#ov.hide", { state: "attached" });
  }
  console.log("Einführung");
  await page.fill("#aem", "smoke@example.com");
  await page.fill("#apw", "Test-Passwort-123");
  await page.click("#abtn");
  await page.waitForSelector("#ob:not(.hide) .obh");
  ok((await page.textContent(".obh")).includes("Willkommen bei Prämio"), "Nach dem Registrieren: Einführung beginnt mit Willkommen");
  ok((await page.textContent(".innote")).includes("Bitte lies jede Seite"), "Erste Seite: Hinweis, alles zu lesen");
  ok(await page.locator("#ob .obd").count() === 0 && (await page.textContent("#ob .obstep")).includes("Schritt 2 von 11") && await page.locator("#ob .obbar").count() === 1, "Neu hier: keine vier Balken, dieselbe Schrittanzeige wie in der Einrichtung");
  ok(await page.locator('#ob [data-a="introskip"]').count() === 0 && await page.locator("#ob .intop").count() === 0, "Oben kein Zurück und kein Überspringen: Die Einführung wird ganz durchgegangen");
  ok(await page.locator('#ob .btns [data-a="introback"]').isVisible() && await page.locator('#ob .btns [data-a="intronext"]').isVisible(), "Unten zwei Knöpfe: Zurück und Weiter");
  await page.click('#ob [data-a="introback"]');
  ok(await page.locator('#ob [data-a="obnext"]').count() === 1 && (await page.textContent("#ob .obstep")).includes("Schritt 1 von 11"), "Zurück auf der ersten Seite führt zum Anmelde-Schritt");
  await page.click('#ob [data-a="obnext"]');
  await page.waitForSelector('#ob .innote');
  {
    const t = await page.textContent("#ob .inbody");
    ok(!t.includes("Aktionen im Pool") && !t.includes("Prämie für ein Konto") && !/\d+ bis \d+ €/.test(t), "Erste Seite: keine Zahlen-Kacheln und keine Spanne „100 bis 250 €“");
    ok(t.includes("wirbst du Freunde"), "Erste Seite: auch fürs Werben gibt es etwas");
  }
  await page.click('[data-a="intronext"]');
  {
    ok((await page.textContent(".obh")).includes("So geht") && await page.locator("#ob .ivid .vsc").count() === 13, "Zweite Seite: Video mit 13 Szenen, einmal durch die App");
    const cap = () => page.textContent("#ob .vcap");
    ok((await cap()).includes("Fokus") && (await cap()).includes("Kalender") && await page.locator("#ob .vsc.on .vcal").count() === 1 && await page.locator("#ob .vsc.on .vnav .on", { hasText: "Fokus" }).count() === 1, "Video beginnt im Fokus mit dem Kalender");
    {
      const g = await page.evaluate(() => { const h = document.querySelector("#ob .obh").getBoundingClientRect(), v = document.querySelector("#ob .ivid").getBoundingClientRect(); return v.top - h.bottom; });
      ok(g >= 14, `Abstand zwischen Überschrift und Video wie bei Text (${Math.round(g)} px)`);
    }
    ok(await page.locator("#ob .btns.wait").count() === 1 && !(await page.locator('#ob [data-a="intronext"]').isVisible()), "„Weiter“ ist erst versteckt");
    const box = await page.locator("#ob .ivid").boundingBox();
    ok(box.width >= 350, `Video ist größer (${Math.round(box.width)} px breit)`);
    ok(await page.locator("#ob .vhint").count() === 0 && !(await page.textContent("#ob .inbody")).includes("Rechts tippen"), "Kein Hinweis „Rechts tippen …“ mehr unter dem Video");
    ok(await page.evaluate(() => getComputedStyle(document.querySelector("#ob .btns")).display) === "none", "Solange „Weiter“ fehlt, nimmt er auch keinen Platz weg");
    await page.waitForTimeout(5600);
    ok((await cap()).includes("Fokus") && await page.evaluate(() => document.querySelectorAll("#ob .vsc")[0].classList.contains("on")), "Szene läuft nach einer Pause von vorn, statt von selbst weiterzuspringen");
    const tap = (where) => page.mouse.click(box.x + (where === "l" ? 20 : where === "r" ? box.width - 20 : box.width / 2), box.y + 100);
    await tap("r");
    ok((await cap()).includes("Weitermachen") && await page.locator("#ob .vsc.on .vkc").count() === 2, "Rechts antippen: Weitermachen zeigt, was gerade ansteht");
    await tap("r");
    ok((await cap()).includes("Aktionen") && await page.locator("#ob .vsc.on .vplus").count() === 1, "Rechts antippen springt weiter: Plus oben in der Mitte unter Aktionen");
    await tap("l");
    ok((await cap()).includes("Weitermachen"), "Links antippen springt eine Szene zurück");
    await tap("m");
    ok(await page.locator("#ob .ivid.paused").count() === 1, "Mitte antippen hält das Video an");
    await page.waitForTimeout(4600);
    ok((await cap()).includes("Weitermachen"), "Angehalten bleibt die Szene stehen");
    await tap("m");
    ok(await page.locator("#ob .ivid.paused").count() === 0, "Nochmal Mitte: Video läuft weiter");
    const swipe = (dx) => page.evaluate((dx) => { const el = document.getElementById("ob"), t = (x) => [new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 })];
      el.dispatchEvent(new TouchEvent("touchstart", { touches: t(200), changedTouches: t(200), bubbles: true }));
      el.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: t(200 + dx), bubbles: true })); }, dx);
    await swipe(-120);
    ok((await cap()).includes("Aktionen") && (await page.textContent("#ob .obh")).includes("So geht"), "Nach links wischen: nächste Szene, nicht die nächste Seite");
    await swipe(120);
    ok((await cap()).includes("Weitermachen") && (await page.textContent("#ob .obh")).includes("So geht"), "Nach rechts wischen: Szene zurück");
    const seen = [];
    for (let i = 0; i < 11; i++) { await tap("r"); seen.push(await cap()); }
    ok(seen.some((x) => x.includes("Werbelink eines Freundes")) && seen.some((x) => x.includes("Nach rechts wischen")) && seen.some((x) => x.includes("Auf +")) && seen.some((x) => x.includes("Nach links")),
      "Freundes-Link, rechts wischen, Plus, links zurück");
    ok(seen[8].includes("warten") && await page.locator('#ob .vsc[data-k="10"] .vwr').count() === 3 && (await page.textContent('#ob .vsc[data-k="10"]')).includes("wieder Neukunde"), "Warten: Prämie, Kündigung, wieder Neukunde");
    ok(seen[9].includes("Community") && seen[10].includes("Konto") && seen[10].includes("verdient"), "Am Ende: Community und Konto mit dem Verdienst");
    ok(await page.locator("#ob .vsc.on .vnav .on", { hasText: "Konto" }).count() === 1, "Letzte Szene zeigt den Tab Konto");
    ok(await page.locator("#ob .vsc.on .vbox.hl2").count() === 1 && await page.locator("#ob .vsc.on .vbox.hl3").count() === 1, "Konto: erst „Deine Prämien“, dann „Deine Banken“ hervorgehoben");
    ok(await page.locator("#ob .btns.wait").count() === 1, "In der letzten Szene ist „Weiter“ noch versteckt");
    await page.waitForSelector('#ob .btns:not(.wait) [data-a="intronext"]', { timeout: 7000 });
    ok(true, "Ist die letzte Szene durch, erscheint „Weiter“");
    {
      const v = await page.locator("#ob .ivid").boundingBox(), k = await page.locator('#ob [data-a="intronext"]').boundingBox();
      ok(v.y + v.height < k.y, "Video und „Weiter“ überlappen sich nicht");
    }
    ok(await page.evaluate(() => [...document.querySelectorAll("#ob .vsw")].every((w) => { const c = w.querySelector(".vcard").getBoundingClientRect(), r = w.getBoundingClientRect(); return Math.abs(r.height - c.height) < 1 && Math.abs(r.left - c.left) < 1; })),
      "Wischen in beide Richtungen: Hintergrund genau so groß wie die Zeile, nichts ragt an den Rändern hervor");
    ok(await page.locator('#ob .vsc .vcr', { hasText: "3 Geldeingänge" }).count() === 1, "Bedingung im Video kommt aus dem Pool");
    const t = await page.textContent("#ob .inbody");
    ok(!t.includes("Nach rechts wischen = nächster Schritt") && !t.includes("Rückgängig"), "Kein langer Wisch-Text mehr unter dem Video");
  }
  await page.click('[data-a="introback"]');
  ok((await page.textContent(".obh")).includes("Willkommen"), "Zurück blättert zur ersten Seite");
  await page.click('[data-a="intronext"]');
  ok(!(await page.textContent(".inbody")).includes("So läuft eine Aktion") && !(await page.textContent(".inbody")).includes("Wischen statt Knöpfe"), "Alte Seiten 2 und 3 sind weg");
  await page.click('[data-a="intronext"]');
  ok((await page.textContent(".obh")).includes("Steuern") && (await page.textContent("#ob .obstep")).includes("Schritt 4 von 11"), "Seiten Fristen und Gemeinsam sind weg: danach Steuern");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#ob .inl li")).animationName) === "lin", "Felder gleiten von unten herein");
  await page.click('[data-a="intronext"]');
  ok((await page.textContent(".obh")).includes("Bevor du startest") && await page.locator('[data-a="introskip"]').count() === 0, "Letzte Seite ohne Überspringen");
  ok((await page.textContent('[data-a="intronext"]')).trim() === "Weiter", "Letzte Seite: „Weiter“ statt „Los geht’s“, es kommen ja noch die Fragen");
  await page.click('[data-a="intronext"]');
  await page.waitForSelector("#obf");
  ok((await page.textContent("#ob .obstep")).includes("Schritt 6 von 11"), "Nach der Einführung kommt das Profil, die Schritte zählen weiter");
  await page.click('#ob [data-a="obback"]');
  ok((await page.textContent("#ob .obh")).includes("Bevor du startest"), "Zurück im Profil führt zur letzten Seite der Einführung");
  await page.click('[data-a="intronext"]');
  await page.waitForSelector("#obf");
  await page.click('[data-a="obnext"]');
  ok((await page.textContent("#oberr")).length > 0, "Ohne Namen geht es nicht weiter");
  await page.fill("#obf", "Test");
  await page.fill("#obl", "Person");
  const y = new Date().getFullYear();
  await page.fill("#obbd", (y - 17) + "-01-01");
  await page.click('[data-a="obnext"]');
  ok((await page.textContent("#oberr")).includes("ab 18"), "Unter 18 geht es nicht weiter");
  await page.fill("#obbd", "2000-01-01");
  await page.click('[data-a="obnext"]');
  await page.waitForFunction(() => /Deine Banken/.test(document.querySelector(".obh").textContent));
  ok(true, "Einrichtung fragt nach den Banken");
  ok(await page.evaluate(() => { const b = document.querySelector('[data-a="obhadd"]'), i = b.querySelector("svg"); return Math.abs(i.getBoundingClientRect().top + 8 - (b.getBoundingClientRect().top + b.offsetHeight / 2)) < 6; }), "Plus steht im Knopf „Bank hinzufügen“ neben dem Text");
  await page.click('[data-a="obhadd"]');
  ok((await page.textContent("#obherr")).includes("Banknamen"), "Ohne Banknamen wird nichts hinzugefügt");
  await page.fill("#obhb", "ing diba");
  ok((await page.textContent(".obadd .bok")).includes("ING"), "Andere Schreibweise wird erkannt");
  await page.click('[data-a="obhadd"]');
  ok((await page.textContent("#obhl")).includes("ING") && !(await page.textContent("#obhl")).includes("ing diba"), "Gespeichert wird der einheitliche Name");
  await page.fill("#obhb", "Trade Repbulic");
  ok((await page.textContent(".obadd .bsug")).includes("Meintest du"), "Bei Tippfehlern kommt ein Vorschlag");
  await page.fill("#obhb", "comdi");
  await page.click('.bpk[data-v="comdirect"]');
  ok(await page.inputValue("#obhb") === "comdirect", "Vorschlag antippen übernimmt den Namen");
  await page.click('[data-a="obpick"][data-v="hst|closed"]');
  ok(await page.inputValue("#obhb") === "comdirect", "Eingabe bleibt beim Umschalten erhalten");
  await page.click('[data-a="obhadd"]');
  ok((await page.textContent("#obherr")).includes("Kündigungsdatum"), "Gekündigt ohne Datum geht nicht");
  await page.fill("#obhc", "2026-03-01");
  await page.click('[data-a="obhadd"]');
  ok(await page.locator("#obhl .it").count() === 2, "Zwei Banken eingetragen");
  ok((await page.textContent("#obhl")).includes("Gekündigt am 01.03.2026"), "Kündigungsdatum wird angezeigt");
  for (let i = 0; i < 4; i++) await page.click('[data-a="obnext"]');
  ok(await page.locator("#ob #obq").count() === 1, "Freunde-Schritt: Suche nach Namen");
  ok(await page.evaluate(() => getComputedStyle(document.body).position) === "fixed", "Während der Einrichtung ist die Seite dahinter festgehalten");
  await page.click('[data-a="obdone"]');
  await page.waitForSelector("#ob", { state: "detached" });
  ok(true, "Einrichtung abgeschlossen");
  ok(await page.evaluate(() => getComputedStyle(document.body).position) === "static", "Nach der Einrichtung ist die Seite wieder frei");

  console.log("Keine Beispieldaten mehr");
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")));
  ok(!st.users && !st.pool && !st.refs && !st.chats && st.items.length === 0, "Keine erfundenen Personen, Aktionen oder Chats im Speicher");

  ok((await page.textContent('nav [data-v="cal"]')).includes("Fokus") && await page.locator('nav [data-v="cal"] svg circle').count() === 2, "Erster Tab heißt „Fokus“, mit Fernglas");
  ok(await page.locator("#p-cal .grp").count() === 0, "Ohne Aufgaben am gewählten Tag kein leeres Feld unter dem Kalender");
  ok(await page.locator("#p-cal .cta.pri").count() === 1 && await page.locator("#p-cal .cta svg").count() === 0, "„Weitermachen“ ist hervorgehoben, ohne Pfeil");
  await page.click('#p-cal .cta');
  await page.waitForSelector('#sheet [data-a="custom"]');
  ok(await page.locator('#sheet [data-a="submit"]').count() === 1, "Ohne Aktionen führt der große Knopf zu allen Aktionen, unten Melden und Eigene Aktion");
  ok((await page.textContent("#p-cal .cta")).trim() === "Start", "Ohne offene Eröffnung oder Bedingungen heißt der große Knopf „Start“");
  ok(await page.evaluate(() => getComputedStyle(document.body).position) === "fixed", "Offenes Blatt hält die Seite dahinter fest");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.waitForSelector("#ov.hide", { state: "attached" });
  ok(await page.evaluate(() => getComputedStyle(document.body).position) === "static", "Nach dem Schließen ist die Seite wieder frei");

  console.log("Zum Aktualisieren ziehen");
  {
    const cdp = await ctx.newCDPSession(page);
    const t = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
    await page.evaluate(() => window.scrollTo(0, 0));
    await t("touchStart", 200); for (let y = 210; y <= 260; y += 10) await t("touchMove", y); await t("touchEnd", 260);
    await page.waitForTimeout(200);
    ok(!(await page.textContent("#toast")).includes("Aktualisiert"), "Kurz ziehen aktualisiert nicht");
    await t("touchStart", 200); for (let y = 210; y <= 400; y += 15) await t("touchMove", y); await t("touchEnd", 400);
    await page.waitForFunction(() => document.getElementById("toast").textContent.includes("Aktualisiert"));
    ok(true, "Weit nach unten ziehen aktualisiert und zeigt „Aktualisiert“");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ptr")).opacity === "0");
    ok(true, "Anzeige verschwindet danach wieder");
  }

  console.log("Aktion aus dem Pool starten");
  await page.click('nav [data-v="todo"]');
  const before = await page.locator("#p-todo .it").count();
  await page.click('#p-todo [data-a="offers"]');
  const offers = await page.locator('#sheet [data-a="offer"]').allTextContents();
  ok(offers.length === 2 && offers.some((t) => t.includes("Testbank")), "Pool zeigt nur freigegebene Aktionen aus der Datenbank");
  await page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).click();
  const start = page.locator('#sheet [data-a="choose"]');
  ok(await start.isEnabled(), "Aktion ist startbar");
  await start.click();
  await page.waitForSelector('#sheet a.btn[href^="https://"]');
  ok((await page.textContent("#sheet")).includes("direkt auf der Website der Bank"), "Ohne Werbelink: offizielle Seite der Bank wird angeboten");
  await page.click('#sheet [data-a="close"]');
  await page.waitForTimeout(300);
  await page.click('nav [data-v="todo"]');
  const after = await page.locator("#p-todo .it").count();
  ok(after === before + 1, `Neue Aktion in der Liste (${before} → ${after})`);
  const tb = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Testbank"));
  const exp = new Date(); exp.setDate(exp.getDate() + 58);
  const expIso = exp.getFullYear() + "-" + String(exp.getMonth() + 1).padStart(2, "0") + "-" + String(exp.getDate()).padStart(2, "0");
  ok(tb.open === expIso, `Frist zum Eröffnen: 2 Tage vor Ende der Aktion (${tb.open})`);
  ok((await page.textContent("#p-todo")).includes("Antrag abschließen bis"), "Frist steht in der Liste (und damit im Kalender)");
  /* Vorher gestartete Aktionen ohne Frist bekommen sie nachträglich */
  await idle(page);
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); st.items.find((a) => a.bank === "Testbank").open = ""; localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
  await page.reload(); await page.click('nav [data-v="todo"]');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Testbank").open) === expIso, "Schon gestartete Aktion ohne Frist bekommt sie nachträglich");

  console.log("Kalender: Erinnerungen für Bedingungen");
  {
    const t = new Date(), p2 = (n) => String(n).padStart(2, "0"), di = (d) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
    const today = di(t), rem = today, next1 = di(new Date(t.getFullYear(), t.getMonth() + 1, 1));
    const fr = new Date(t); fr.setMonth(fr.getMonth() + 4);
    await idle(page);
    await page.evaluate(([today, frist]) => {
      const st = JSON.parse(localStorage.getItem("praemien-planer-v2"));
      const a = JSON.parse(JSON.stringify(st.items.find((x) => x.bank === "Testbank")));
      Object.assign(a, { id: "e2e-bed", bank: "Bedingungsbank", stage: 1, open: today, opened: today, frist,
        parts: [{ t: "geld", n: 3, mon: true, min: 1500 }], pd: [0] });
      st.items.push(a); localStorage.setItem("praemien-planer-v2", JSON.stringify(st));
    }, [today, di(fr)]);
    await page.reload(); await page.click('nav [data-v="cal"]');
    await page.click(`#p-cal [data-a="day"][data-v="${rem}"]`);
    const cal = await page.textContent("#p-cal");
    ok(cal.includes("Geldeingang ab 1.500 € (1 von 3)"), `Erinnerung für die Bedingung steht im Kalender (${rem})`);
    ok((await page.textContent("#p-cal .cta")).includes("Weitermachen"), "Mit offenen Bedingungen heißt der große Knopf „Weitermachen“");
    ok(!cal.includes("Eröffnung abschließen"), "Eröffnungs-Termin verschwindet nach der Eröffnung");
    await page.click('#p-cal [data-a="cm"][data-v="1"]');
    await page.click(`#p-cal [data-a="day"][data-v="${next1}"]`);
    ok((await page.textContent("#p-cal")).includes("Geldeingang ab 1.500 € (2 von 3)"), `Nächste Erinnerung am Ersten des Monats (${next1})`);
    await page.click('#p-cal [data-a="cm"][data-v="-1"]');
    const cnt = async () => Number((await page.textContent("#p-cal .cta .tg").catch(() => "0")) || 0);
    const before = await cnt();
    await page.click("#p-cal .cta");
    await page.waitForSelector("#deck");
    ok((await page.textContent("#deck")).includes("Bedingungsbank"), "Offene Monats-Bedingung steht unter „Weitermachen“");
    await page.click("#ov", { position: { x: 10, y: 10 } });
    await page.waitForSelector("#ov.hide", { state: "attached" });
    await idle(page);
    await page.evaluate((today) => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); const a = st.items.find((x) => x.id === "e2e-bed"); a.pd = [1]; a.pdt = [today]; localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); }, today);
    await page.reload(); await page.click('nav [data-v="cal"]');
    ok(await cnt() === before - 1, `Diesen Monat erfüllt: nicht mehr unter „Weitermachen“ (${before} → ${await cnt()})`);
    await page.click(`#p-cal [data-a="day"][data-v="${rem}"]`);
    ok(!(await page.textContent("#p-cal")).includes("Geldeingang ab 1.500 €"), "Diesen Monat erfüllt: heute keine Erinnerung mehr");
    await idle(page);
    await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); st.items = st.items.filter((x) => x.id !== "e2e-bed"); localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
    await page.reload(); await page.click('nav [data-v="todo"]');
  }

  console.log("Prämio unterstützen: nach der Prämie");
  {
    await idle(page);
    await page.evaluate(() => {
      const st = JSON.parse(localStorage.getItem("praemien-planer-v2"));
      st.items.push({ id: "sp0", bank: "Spendbank C", amount: 150, stage: 2, opened: "2026-01-01" });
      localStorage.setItem("praemien-planer-v2", JSON.stringify(st));
    });
    await page.reload(); await page.click('nav [data-v="todo"]');
    await page.click("#p-todo .wfold summary");
    await swipe(page, "Spendbank C", 1);
    await page.waitForSelector("#sheet #paypal");
    ok((await page.getAttribute("#sheet #paypal", "href")) === "https://www.paypal.me/EliasGiptner/1.50EUR", "Nach „Prämie erhalten“: 1 % der Prämie als PayPal-Link");
    ok((await page.textContent("#sheet")).includes("DE23 5001 0517 5460 9240 17"), "Überweisung als Alternative");
    await page.click('#sheet [data-a="close"]');
    const sp0 = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.id === "sp0"));
    ok(sp0.sp === "nein", "Nicht gespendet wird gemerkt");
    await idle(page);
    await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); st.items = st.items.filter((a) => a.id !== "sp0"); localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
  }

  console.log("Prämio unterstützen: Erinnerung alle 6 Monate");
  {
    const old = new Date(); old.setMonth(old.getMonth() - 7);
    const recv = old.getFullYear() + "-" + String(old.getMonth() + 1).padStart(2, "0") + "-" + String(old.getDate()).padStart(2, "0");
    await idle(page);
    await page.evaluate((recv) => {
      const st = JSON.parse(localStorage.getItem("praemien-planer-v2"));
      st.items.push({ id: "sp1", bank: "Spendbank A", amount: 300, stage: 3, recv, sp: "nein" }, { id: "sp2", bank: "Spendbank B", amount: 150, stage: 4, recv, sp: "nein" });
      delete st.spAsk; localStorage.setItem("praemien-planer-v2", JSON.stringify(st));
    }, recv);
    await page.reload();
    await page.waitForSelector("#sheet #paypal", { timeout: 8000 });
    const t = await page.textContent("#sheet");
    ok(t.includes("Bei 2 Aktionen") && t.includes("450") && t.includes("4,50"), "Nach 6 Monaten: Erinnerung mit Anzahl, Summe und 1 %");
    ok((await page.getAttribute("#sheet #paypal", "href")).endsWith("/EliasGiptner/4.50EUR"), "PayPal-Link über die Summe");
    await page.click('#sheet [data-a="close"]');
    let st = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")));
    ok(st.spAsk && st.items.filter((a) => a.sp === "nein").length === 2, "Wieder nicht gespendet: bleibt gemerkt, nächste Erinnerung in 6 Monaten");
    await page.reload(); await page.waitForTimeout(3000);
    ok(await page.locator("#ov.hide").count() === 1, "Kein zweites Mal direkt danach");
    await idle(page);
    await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); delete st.spAsk; localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
    await page.reload();
    await page.waitForSelector('#sheet [data-a="spja"][data-close]', { timeout: 8000 });
    await page.click('#sheet [data-a="spja"][data-close]');
    st = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")));
    ok(st.items.filter((a) => a.sp === "ja").length === 2, "„Hab ich überwiesen“ zählt für alle diese Aktionen");
    await idle(page);
    await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); st.items = st.items.filter((a) => !/^sp\d/.test(a.id)); localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
    await page.reload(); await page.click('nav [data-v="todo"]');
  }

  ok(await page.locator("#p-todo .wfold summary").count() === 1 &&(await page.textContent("#p-todo")).includes("Konto eröffnen"), "Aktionen-Tab: Überschriften und aufklappbares Warten");
  ok(await page.locator("#p-todo .grp .muted").count() === 0, "Keine leeren Kacheln");
  console.log("Eigene Aktion ohne Pool");
  await page.click('#p-todo [data-a="offers"]');
  await page.click('#sheet [data-a="custom"]');
  await page.fill('#sheet [data-f="bank"]', "Meine Bank");
  await page.fill('#sheet [data-f="amount"]', "50");
  await page.click('#sheet [data-a="save"]');
  await page.click('nav [data-v="todo"]');
  ok(await page.locator("#p-todo .it", { hasText: "Meine Bank" }).count() === 1, "Eigene Aktion eingetragen");
  await page.locator("#p-todo .it", { hasText: "Meine Bank" }).click();
  await page.waitForSelector("#sheet .note");
  ok(await page.locator('#sheet [data-a="adv"], #sheet [data-a="undo"]').count() === 0 && (await page.textContent("#sheet")).includes("nach rechts wischen"), "Im Fenster keine Weiter-/Zurück-Knöpfe, sondern Hinweis aufs Wischen");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(page, "Meine Bank", -1);
  ok(await page.locator("#p-todo .swr", { hasText: "Meine Bank" }).count() === 0 && (await page.textContent("#toast")).includes("entfernt"), "Bei „Konto eröffnen“ nach links: eigene Aktion wird entfernt");
  ok(await page.locator("#ov.hide").count() === 1, "Wischen öffnet kein Fenster");
  await page.click("#toast .tact");
  ok(await stageOf(page, "Meine Bank") === 0, "Rückgängig holt sie zurück");
  await swipe(page, "Testbank", -1);
  ok(await page.locator("#p-todo .swr", { hasText: "Testbank" }).count() === 0 && (await page.textContent("#toast")).includes("wieder in der Aktionsliste"), "Pool-Aktion bei „Konto eröffnen“ nach links: zurück in die Aktionsliste");
  await page.click('#p-todo [data-a="offers"]');
  ok(await page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).count() === 1, "Dort kann man sie neu auswählen");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.waitForSelector("#ov.hide", { state: "attached" });
  await page.click("#toast .tact").catch(() => {});
  if (!(await page.locator("#p-todo .swr", { hasText: "Testbank" }).count())) {
    await page.click('#p-todo [data-a="offers"]');    await page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).click(); await page.click('#sheet [data-a="choose"]');
    await page.waitForSelector('#sheet [data-a="close"]'); await page.click('#sheet [data-a="close"]'); await page.waitForTimeout(300);
  }
  ok(await page.locator("#p-todo .swr", { hasText: "Testbank" }).count() === 1, "Testbank wieder gestartet");
  await swipe(page, "Meine Bank", 1);
  ok(await stageOf(page, "Meine Bank") === 1, "Nach rechts wischen: nächster Schritt");
  ok(await page.locator('#sheet [data-a="brefsave"][data-v="Meine Bank"]').count() === 1, "Konto eröffnet: gleich die Seite zum Werbelink der Bank");
  await page.click("#ov", { position: { x: 10, y: 10 } }); await page.waitForSelector("#ov.hide", { state: "attached" });
  ok((await page.locator("#p-todo .swr", { hasText: "Meine Bank" }).textContent()).includes("(geschätzt)"), "Eigene Aktion: Frist für die Bedingungen wird geschätzt und so gekennzeichnet");
  ok((await page.textContent("#toast")).includes("Konto eröffnet"), "Meldung mit Rückgängig");
  await page.click("#toast .tact");
  ok(await stageOf(page, "Meine Bank") === 0, "Rückgängig nimmt den Schritt zurück");
  await swipe(page, "Meine Bank", 1);
  await page.click("#ov", { position: { x: 10, y: 10 } }); await page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(page, "Meine Bank", -1);
  ok(await stageOf(page, "Meine Bank") === 0, "Nach links wischen: einen Schritt zurück");
  const b0 = await page.locator("#p-todo .swr", { hasText: "Meine Bank" }).boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2 + 30, b0.y + b0.height / 2, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(400);
  ok(await stageOf(page, "Meine Bank") === 0 && await page.locator("#ov.hide").count() === 1, "Kurzes Ziehen ändert nichts");

  console.log("Speichern und Neuladen");
  await page.reload();
  await page.click('nav [data-v="todo"]');
  ok(await page.locator("#p-todo .it").count() === after + 1, "Aktionen sind nach Neuladen noch da");
  ok(await page.locator("#ob:not(.hide)").count() === 0, "Einrichtung kommt nicht erneut");
  await page.click('nav [data-v="acc"]');
  await page.click('#p-acc [data-a="intro"]');
  await page.waitForSelector("#intro .obh");
  ok((await page.textContent("#intro .obh")).includes("Willkommen"), "Einführung lässt sich im Konto erneut ansehen");
  ok(await page.locator("#intro .obd i").count() === 4 && await page.locator("#intro .obstep").count() === 0, "Erneut angesehen: vier Seiten-Balken statt Einrichtungs-Schritten");
  ok(await page.locator('#intro .btns [data-a="introskip"]', { hasText: "Schließen" }).isVisible() && await page.locator("#intro .intop").count() === 0, "Erneut angesehen: unten Schließen und Weiter, oben nichts");
  await page.click('#intro [data-a="intronext"]');
  ok(await page.locator("#intro .btns.wait").count() === 1 && !(await page.locator('#intro [data-a="intronext"]').isVisible()), "Auch beim erneuten Ansehen ist „Weiter“ erst nach dem Video da");
  {
    const b = await page.locator("#intro .ivid").boundingBox();
    for (let i = 0; i < 12; i++) await page.mouse.click(b.x + b.width - 20, b.y + 100);
    await page.waitForSelector('#intro .btns:not(.wait) [data-a="intronext"]', { timeout: 7000 });
  }
  for (let i = 0; i < 2; i++) await page.click('#intro [data-a="intronext"]');
  await page.click('#intro [data-a="faq"]');
  await page.waitForSelector("#sheet details.fq");
  ok(true, "Letzte Einführungsseite verlinkt die Häufigen Fragen");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.click('#intro [data-a="intronext"]');
  await page.waitForSelector("#intro", { state: "detached" });
  ok(true, "Einführung schließt wieder");

  ok((await page.textContent("#p-acc")).includes("ING") && (await page.textContent("#p-acc")).includes("comdirect"), "Banken aus der Einrichtung stehen im Konto");
  ok(!(await page.textContent("#p-acc")).includes("Gekündigt am") && !(await page.textContent("#p-acc")).includes("Konto noch offen"), "Liste der Banken ohne Unterzeile");
  ok((await page.textContent('#bgrp [data-fold="bgmine"]')).includes("ING"), "Offenes eigenes Konto steht unter „Alltagskonten“");
  ok((await page.textContent('#bgrp [data-fold="bglock"]')).includes("comdirect") && (await page.locator('#bgrp [data-fold="bglock"] .it:has-text("comdirect") .bdg').textContent()).includes("bis ca."), "Gekündigtes Konto steht unter „Gesperrt für Aktionen“ mit Datum");
  ok(await page.locator("#bgrp details[open]").count() === 0 && !(await page.locator('#bgrp .it:has-text("ING")').isVisible()), "Gruppen sind zugeklappt");
  await page.click('#bgrp [data-fold="bgmine"] summary');
  ok(await page.locator('#bgrp .it:has-text("ING")').isVisible(), "Antippen klappt die Gruppe auf");

  console.log("Häufige Fragen");
  await page.click('#p-acc [data-a="faq"]');
  await page.waitForSelector("#sheet details.fq");
  ok(await page.locator("#sheet details.fq").count() >= 10, "Häufige Fragen sind da");
  ok(await page.locator("#sheet details.fq[open]").count() === 0, "Alle Fragen sind zu Beginn zugeklappt");
  await page.click("#fq-steuern summary");
  ok((await page.textContent("#fq-steuern")).includes("Grundfreibetrag"), "Frage klappt auf");
  ok(await page.locator("#sheet .fsrc a").count() >= 5, "Quellen sind verlinkt");
  ok(await page.locator('#sheet [data-a="close"]').count() === 0, "Kein Schließen-Knopf mehr");
  ok(await page.evaluate(() => document.documentElement.classList.contains("lock")), "Seite dahinter ist gesperrt, solange das Sheet offen ist");
  await page.evaluate(() => { document.getElementById("sheet").scrollTop = 600; });
  const g = await page.locator("#sheet .grab").boundingBox();
  ok(g && g.y >= 0 && g.y < 200, "Griff bleibt beim Scrollen oben sichtbar");
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + i * 30);
  await page.mouse.up();
  await page.waitForSelector("#ov.hide", { state: "attached" });
  ok(!(await page.evaluate(() => document.documentElement.classList.contains("lock"))), "Am Griff runterziehen schließt das Sheet, Seite wieder frei");

  console.log("Blatt und Hintergrund");
  {
    await page.click('nav [data-v="todo"]');
    await page.click('#p-todo [data-a="offers"]');
    await page.waitForSelector("#sheet .grab");
    const g = await page.evaluate(() => getComputedStyle(document.querySelector("#sheet .grab")).backgroundImage);
    ok(/gradient/.test(g) && /rgba\(0, 0, 0, 0\)|transparent/.test(g), "Griff oben im Blatt läuft weich aus statt als grauer Balken");
    await page.click("#ov", { position: { x: 10, y: 10 } });
    await page.waitForSelector("#ov.hide", { state: "attached" });
    const top = await page.evaluate(() => getComputedStyle(document.body, "::before").backgroundImage);
    ok(top.startsWith("linear-gradient"), "Hintergrund beginnt oben in der Farbe der Statusleiste");
  }

  console.log("Alle Tabs");
  for (const t of ["cal", "com", "acc", "todo"]) {
    await page.click(`nav [data-v="${t}"]`);
    ok(await page.locator(`#p-${t}:not(.hide)`).count() === 1, `Tab ${t} öffnet`);
  }
  await page.click('nav [data-v="com"]');
  ok(await page.locator('#p-com [data-a="login"]').count() === 0, "Community mit Konto: kein Anmelde-Hinweis");
  await page.click('nav [data-v="acc"]');
  ok(await page.locator('#p-acc [data-a="admin"]').count() === 0, "Kein Admin-Bereich für normale Nutzer");
  await page.click('#p-acc [data-a="legal"][data-v="datenschutz"]');
  ok((await page.textContent("#sheet")).includes("Deine Rechte"), "Datenschutz-Seite öffnet");
  await page.click("#ov", { position: { x: 10, y: 10 } });
  ok(await page.locator('#p-acc [data-a="profedit"], #p-acc [data-a="zinstoggle"], #p-acc [data-a="rmphoto"]').count() === 0, "Konto-Tab ist aufgeräumt: Daten und Einstellungen stecken im Profil-Knopf");
  await page.click('#p-acc [data-a="settings"]');
  await page.waitForSelector('#sheet [data-a="zinstoggle"]');
  ok(await page.locator('#sheet [data-a="profedit"]').count() === 1 && await page.locator('#sheet [data-a="export"]').count() === 0, "Profil und Einstellungen: Angaben und Einstellungen, kein Backup mehr");
  await page.waitForFunction(() => !/Fristen, Antworten/.test(document.getElementById("pushs").textContent));
  ok(!/brauchst du ein Konto/.test(await page.textContent("#pushs")), "Benachrichtigungen: Stand wird angezeigt, kein Hinweis aufs Konto");
  await page.click('#sheet [data-a="zinstoggle"]');
  await page.click("#ov", { position: { x: 10, y: 10 } });
  await page.waitForSelector("#ov.hide", { state: "attached" });
  await page.click('nav [data-v="zins"]');
  ok((await page.textContent("#p-zins")).includes("Zinsbank"), "Zinsen kommen aus der Datenbank");

  console.log("Aktion nachtragen");
  {
    const iso = (d) => d.toISOString().slice(0, 10), past = new Date(); past.setMonth(past.getMonth() - 2); past.setDate(1);
    const fut = new Date(); fut.setDate(fut.getDate() + 5);
    await page.click('nav [data-v="todo"]');
    await page.click('#p-todo [data-a="offers"]');    await page.locator('#sheet [data-a="offer"]', { hasText: "Kartenbank" }).click();
    await page.click('#sheet [data-a="late"]');
    await page.click('#sheet [data-a="latesave"]');
    ok((await page.textContent("#sheet #err")).includes("Tag der Kontoeröffnung"), "Nachtragen ohne Datum: Hinweis");
    await page.fill('#sheet [data-f="opened"]', iso(fut));
    await page.click('#sheet [data-a="latesave"]');
    ok((await page.textContent("#sheet #err")).includes("Zukunft"), "Nachtragen mit Datum in der Zukunft: Hinweis");
    await page.fill('#sheet [data-f="opened"]', iso(past));
    await page.click('#sheet [data-a="latest"][data-v="2"]');
    await page.click('#sheet [data-a="latesave"]');
    await page.waitForSelector("#ov.hide", { state: "attached" });
    const it = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Kartenbank"));
    ok(it && it.stage === 2 && it.opened === iso(past) && !!it.payout && it.sd === 5, "Nachgetragen: Phase, Eröffnungstag und nächster Termin gesetzt");
    ok((await page.textContent("#toast")).includes("nachgetragen") && (await page.textContent("#p-todo")).includes("Kartenbank"), "Meldung und Aktion in der Liste");
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("praemien-planer-v2")); d.items.find((a) => a.bank === "Kartenbank").stage = 1; d.items.find((a) => a.bank === "Kartenbank").frist = ""; localStorage.setItem("praemien-planer-v2", JSON.stringify(d)); });
    await page.reload(); await page.click('nav [data-v="todo"]');
    const f0 = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Kartenbank").frist);
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Kartenbank").id);
    await page.evaluate((v) => document.querySelector("#p-todo").insertAdjacentHTML("beforeend", '<button id="ed" data-a="editdata" data-v="' + v + '">e</button>'), id);
    await page.click("#ed");
    const later = new Date(past); later.setMonth(later.getMonth() + 1);
    await page.fill('#sheet [data-f="opened"]', iso(later));
    await page.click('#sheet [data-a="save"]');
    const f1 = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Kartenbank").frist);
    ok(!!f0 && !!f1 && f1 > f0, "Eröffnungstag im Bearbeiten geändert: berechnete Frist rückt mit");
  }

  console.log("Kaputter Speicher");
  await page.evaluate(() => localStorage.setItem("praemien-planer-v2", "{kaputt"));
  await page.reload();
  const keys = await page.evaluate(() => Object.keys(localStorage));
  ok(keys.some((k) => k.startsWith("praemien-planer-v2-kaputt-")), "Beschädigte Daten werden beiseitegelegt statt überschrieben");
  await page.waitForSelector("#ob", { state: "detached" });
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.length > 0), "Mit Konto: Daten kommen danach aus der Cloud zurück");

  console.log("Alter Prototyp-Stand wird aufgeräumt");
  await idle(page);
  await page.evaluate(() => localStorage.setItem("praemien-planer-v2", JSON.stringify({
    _sync: JSON.parse(localStorage.getItem("praemien-planer-v2"))._sync, v: 2, seedV: 8, profile: { onboarded: true, first: "Alt", last: "Stand", name: "Alt Stand", history: [], helped: {} },
    items: [{ id: "x1", poolId: "p1", ref: "r1", bank: "1822direkt", amount: 200, stage: 1, cond: "x" }],
    pool: [{ id: "p1" }], users: [{ id: "u1", name: "Lena K." }], refs: [{ id: "r1" }], chats: { p1: [] }, pub: {}, tg: [], adminMsgs: [], motm: {},
  })));
  await page.reload();
  const up = await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")));
  ok(!up.users && !up.pool && !up.refs && up.items.length === 1 && up.items[0].poolId === "" && up.items[0].ref === "", "Beispieldaten entfernt, eigene Aktion behalten");

  console.log("Deine Banken zeigt nur offene oder gesperrte Banken");
  await idle(page);
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("praemien-planer-v2")), m = new Date(); m.setMonth(m.getMonth() - 1);
    d.profile.history = [{ bank: "Altbank", closed: "2015-01-01" }, { bank: "Offenbank", closed: "" }, { bank: "Sperrbank", closed: m.toISOString().slice(0, 10) }];
    d.items.push({ id: "x2", poolId: "", bank: "Fertigbank", amount: 50, stage: 4, cond: "x", cancel: "2015-01-01", cancelled: "2015-01-01", lock: 12 });
    d.items.push({ id: "x3", poolId: "", bank: "Wartebank", amount: 300, stage: 2, cond: "x", payout: new Date().getFullYear() + "-12-31" });
    d.items.push({ id: "x4", poolId: "", bank: "Kuendbank", amount: 100, stage: 3, cond: "x", cancel: "2099-01-01" });
    localStorage.setItem("praemien-planer-v2", JSON.stringify(d));
  });
  await page.reload();
  await page.click('nav [data-v="acc"]');
  const grp = (g) => page.textContent('#bgrp [data-fold="bg' + g + '"]');
  ok((await grp("run")).includes("Wartebank") && (await grp("run")).includes("Aktion läuft") && (await page.locator('#bgrp .it:has-text("Wartebank") .bdg').textContent()).includes("Prämie kommt"), "Ohne Prämie: unter „Aktion läuft“, mit dem Schritt");
  ok((await grp("kw")).includes("Kuendbank") && (await grp("kw")).includes("Warten bis Kündigung") && (await page.locator('#bgrp .it:has-text("Kuendbank") .bdg').textContent()).includes("ab 01.01.2099"), "Prämie da: unter „Warten bis Kündigung“, mit Datum");
  ok((await grp("mine")).includes("Offenbank") && (await grp("mine")).includes("Alltagskonten"), "Selbst eingetragen und offen: unter „Alltagskonten“");
  ok((await grp("lock")).includes("Sperrbank") && (await grp("lock")).includes("Gesperrt für Aktionen"), "Gekündigt: unter „Gesperrt für Aktionen“");
  ok(/\d/.test(await page.textContent('#bgrp [data-fold="bglock"] summary .kn')), "Jede Gruppe zeigt die Anzahl");
  const secs = () => page.evaluate(() => [...document.querySelectorAll("#p-acc .sec")].map((e) => e.textContent));
  let order = await secs();
  const at = (t) => order.findIndex((x) => x.includes(t));
  ok(at("Deine Prämien") >= 0 && at("Freunde") < 0 && at("Deine Prämien") < at("Freigrenze"), "Konto: erst deine Prämien, dann die Freigrenze (Freunde nur in der Community)");
  await idle(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("praemien-planer-v2")); d.profile.tax = "no"; localStorage.setItem("praemien-planer-v2", JSON.stringify(d)); });
  await page.reload(); await page.click('nav [data-v="acc"]');
  order = await secs();
  ok(at("Freigrenze") < 0 && !(await page.textContent("#p-acc")).includes("256") && at("Deine Prämien") >= 0, "Unter dem Grundfreibetrag: keine Freigrenze im Konto");
  await idle(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("praemien-planer-v2")); d.profile.tax = ""; localStorage.setItem("praemien-planer-v2", JSON.stringify(d)); });
  await page.reload(); await page.click('nav [data-v="acc"]');
  const acc = await page.textContent("#p-acc");
  ok(acc.includes("Offenbank") && acc.includes("Sperrbank") && acc.includes("1822direkt"), "Offene Konten, gesperrte Banken und laufende Aktionen stehen da");
  const banks = await page.evaluate(() => { const h = [...document.querySelectorAll("#p-acc .sec")].find((e) => e.textContent.includes("Deine Banken")); return h && h.nextElementSibling ? h.nextElementSibling.textContent : ""; });
  ok(banks.includes("Offenbank") && !banks.includes("Altbank") && !banks.includes("Fertigbank"), "Banken, bei denen man wieder Neukunde ist, sind ausgeblendet");
  ok(!(await page.locator('#p-acc [data-fold="pr"] [data-a="edit"]').first().isVisible()) && (await page.textContent('#p-acc [data-fold="pr"]')).includes("Fertigbank"), "Abgeschlossene Aktion steht in „Deine Prämien“ (zugeklappt)");

  const bars = await page.evaluate(() => [...document.querySelectorAll("#p-acc .bw .bs")].map((b) => [...b.children].filter((i) => parseFloat(i.style.width) > 0).map((i) => i.getAttribute("style"))));
  ok(bars.length === 2 && bars[1].some((x) => x.includes("var(--wa)")) && bars[1].some((x) => x.includes("var(--ac)")), "Erhalten + erwartet: Was über der Freigrenze liegt, ist gelb wie oben");
  console.log("Kreuz neben einer Bank fragt nach");
  await page.evaluate(() => document.querySelectorAll("#bgrp details").forEach((d) => { d.open = true; }));
  const xb = (b) => page.click('#p-acc .it:has-text("' + b + '") [data-a="hdel"]');
  await xb("Offenbank");
  ok((await page.textContent("#sheet h1")).includes("Konto bei Offenbank gekündigt?"), "Offenes Konto: Kündigung muss bestätigt werden");
  await page.click('#sheet [data-a="close"]');
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).profile.history.find((h) => h.bank === "Offenbank").closed)) === "", "Abbrechen ändert nichts");
  await xb("Offenbank");
  await page.fill("#hdc", "2999-01-01");
  await page.click('#sheet [data-a="hclose"]');
  ok((await page.textContent("#err")).includes("bis heute"), "Kündigung in der Zukunft geht nicht");
  const today = await page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
  await page.fill("#hdc", today);
  await page.click('#sheet [data-a="hclose"]');
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).profile.history.find((h) => h.bank === "Offenbank").closed)) === today, "Bestätigt: Kündigungsdatum ist gespeichert, Bank bleibt in der Liste");
  ok((await page.textContent('#bgrp [data-fold="bglock"]')).includes("Offenbank") && !(await page.textContent('#bgrp')).includes("Alltagskonten"), "Danach unter „Gesperrt für Aktionen“");
  await xb("Sperrbank");
  ok((await page.textContent("#sheet h1")).includes("Sperrbank entfernen?"), "Gekündigte Bank: Entfernen muss bestätigt werden");
  await page.click('#sheet [data-a="hrm"]');
  ok(!(await page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).profile.history.some((h) => h.bank === "Sperrbank"))), "Bestätigt: Eintrag ist weg");
  console.log("Offline");
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  const swReady = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
  if (!swReady) { await page.reload(); await page.waitForTimeout(1500); }
  await ctx.setOffline(true);
  await page.reload();
  ok(await page.locator("nav button").count() >= 4, "App öffnet ohne Internet");
  await page.click('nav [data-v="todo"]');
  await page.click('#p-todo [data-a="offers"]');
  ok(await page.locator('#sheet [data-a="offer"]').count() === 2, "Pool ist offline aus dem Zwischenspeicher da");
  await ctx.setOffline(false);

  const manifest = await page.evaluate(async () => {
    const l = document.querySelector('link[rel="manifest"]');
    return l ? (await fetch(l.href)).json() : null;
  });
  ok(manifest && manifest.name === "Prämio" && manifest.icons.length >= 3, "Manifest zum Installieren vorhanden");

  console.log("Zwei Aktionen derselben Bank");
  await fake.sql(`insert into public.offers (bank, amount, cond, status, product, max_age) values
    ('Doppelbank', 300, 'x', 'ok', 'Junges Konto (18 bis 29)', 29), ('Doppelbank', 200, 'y', 'ok', 'Girokonto (kein Basiskonto)', 0),
    ('Altbank', 300, 'x', 'ok', 'Junges Konto (18 bis 20)', 20), ('Altbank', 200, 'y', 'ok', 'Girokonto', 0)`);
  await idle(page);
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("praemien-planer-v2")); st.profile.birth = "2000-01-01"; localStorage.setItem("praemien-planer-v2", JSON.stringify(st)); });
  await page.reload();
  await page.click('nav [data-v="todo"]');
  await page.click('#p-todo [data-a="offers"]');
  await page.waitForSelector('#sheet [data-a="offer"]:has-text("Doppelbank")');
  const dop = page.locator('#sheet [data-a="offer"]:has-text("Doppelbank")');
  ok(await dop.count() === 1 && /300/.test(await dop.locator(".amt").textContent()), "Pro Bank nur die höhere Aktion, wenn man für beide berechtigt ist");
  ok((await dop.locator(".prod").textContent()) === "Junges Konto", "Liste nennt das Konto, wenn eine Bank mehrere Aktionen hat");
  const alt = page.locator('#sheet [data-a="offer"]:has-text("Altbank")');
  ok(await alt.count() === 1 && /200/.test(await alt.locator(".amt").textContent()), "Zu alt für die höhere: die passende Aktion der Bank erscheint");
  ok(await page.locator('#sheet [data-a="offer"]:has-text("Kartenbank") .prod').count() === 0, "Bei nur einer Aktion kein Kontoname");

  console.log("Bisher ohne Konto genutzt");
  {
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p2 = await c2.newPage();
    p2.on("pageerror", (e) => errors.push("ohne Konto: " + String(e)));
    await p2.goto(URL0);
    await p2.evaluate(() => localStorage.setItem("praemien-planer-v2", JSON.stringify({ v: 2, seedV: 9,
      profile: { onboarded: true, first: "Lokal", last: "Nutzer", name: "Lokal Nutzer", birth: "1990-01-01", history: [] },
      items: [{ id: "lok1", poolId: "", bank: "Lokalbank", amount: 50, stage: 1, cond: "x" }] })));
    await p2.reload();
    await p2.waitForSelector("#ob:not(.hide) #aem");
    ok((await p2.textContent("#ob")).includes("nur noch mit Konto"), "Wer bisher ohne Konto war, muss sich anmelden");
    await p2.fill("#aem", "lokal@example.com");
    await p2.fill("#apw", "Test-Passwort-123");
    await p2.click("#abtn");
    await p2.waitForSelector("#ob", { state: "detached" });
    ok(await p2.locator("#intro:not(.hide)").count() === 0, "Keine neue Einführung für bisherige Nutzer");
    await p2.click('nav [data-v="todo"]');
    ok((await p2.textContent("#p-todo")).includes("Lokalbank"), "Daten vom Gerät sind nach dem Anmelden noch da");
    await idle(p2);
    ok(true, "Daten vom Gerät sind ins Konto hochgeladen");
    await c2.close();
  }

  ok(errors.length === 0, "Keine JavaScript-Fehler" + (errors.length ? ": " + errors.join(" | ") : ""));
} catch (e) {
  console.log("Abbruch:", e.message.split("\n")[0]);
  console.log("JavaScript-Fehler bis hier:", errors.join(" | ") || "keine");
  failed = true;
} finally {
  await browser.close();
  server.kill();
  await fake.close();
}
process.exit(failed ? 1 : 0);
