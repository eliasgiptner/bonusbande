/* Community-Test mit zwei Personen gegen den lokalen Supabase-Nachbau:
   Freundschaft, Aktion melden und freigeben, Werbelink teilen und nutzen,
   Ranking, Hilfe-Chat, Nachricht ans Team, Zinsen pflegen, Konto löschen.
   Aufruf: npm run test:e2e */
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { iso, addM } from "../../src/lib/util.js";
import { startFakeSupabase } from "./fake-supabase.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const PORT = 4175, API = 54321, URL0 = `http://localhost:${PORT}/`;
execFileSync("bash", ["tests/e2e/setup-db.sh", "praemio_e2e"], { stdio: "inherit" });
const fake = await startFakeSupabase({ port: API, db: "praemio_e2e" });
await fake.sql(`insert into public.offers (bank, amount, cond, steps, step_unit, status, ref_limit, cond_months, payout_months, keep_months) values
  ('Testbank', 150, '3 Monate Geldeingang ab 700 €', 3, 'Geldeingänge', 'ok', 1, 4, 5, 12),
  ('Kartenbank', 50, 'Kreditkarte beantragen und 3 Zahlungen', 3, 'Zahlungen', 'ok', 0, null, null, null)`);
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--outDir", "dist-test"], { stdio: "pipe", env: { ...process.env, VITE_SUPABASE_URL: "http://127.0.0.1:54321" } });
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => { if (String(d).includes(String(PORT))) res(); });
  server.on("exit", () => rej(new Error("Server nicht gestartet")));
  setTimeout(() => rej(new Error("Server-Timeout")), 20000);
});

let failed = false;
const errors = [];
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
const browser = await chromium.launch();

async function person(first, last, email) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(first + ": " + String(e)));
  page.on("console", (m) => { if (/Content Security Policy|Refused to/.test(m.text())) errors.push(first + ": " + m.text()); });
  /* Der Hinweis „Benachrichtigungen aktivieren?“ kommt ein paar Sekunden nach dem Laden. Springt er mitten in einen
     anderen Schritt, schließen wir ihn wie „Später“ (die Prüfung dazu weiter unten öffnet ihn gezielt). */
  await page.addLocatorHandler(page.locator('#ov:not(.hide) #sheet h1:has-text("Benachrichtigungen aktivieren?")'), async () => {
    await page.evaluate(() => { const o = document.getElementById("ov"); if (!o.classList.contains("hide")) o.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  });
  await page.goto(URL0);
  await skipIntro(page);
  await page.waitForSelector("#ob:not(.hide) #aem");
  await page.fill("#aem", email);
  await page.fill("#apw", "Test-Passwort-123");
  await page.click("#abtn");
  await introWeg(page);
  await page.waitForSelector("#obf", { timeout: 10000 });
  await page.fill("#obf", first);
  await page.fill("#obl", last);
  await page.fill("#obbd", "1995-05-05");
  for (let i = 0; i < 5; i++) await page.click('[data-a="obnext"]');
  await page.click('[data-a="obdone"]');
  await page.waitForSelector("#ob", { state: "detached" });
  /* Neue Konten bekommen ein paar Sekunden nach der Einrichtung den Hinweis „Benachrichtigungen aktivieren?“
     (danach erst wieder in einem Monat). Hier abwarten und schließen, damit er nicht mitten in einen Test springt. */
  const hint = page.locator('#ov:not(.hide) #sheet h1:has-text("Benachrichtigungen aktivieren?")');
  if (await hint.waitFor({ timeout: 10000 }).then(() => true, () => false)) await closeSheet(page);
  return { ctx, page };
}
const sheetText = (p) => p.textContent("#sheet");
async function toastHas(p, t) {
  return p.waitForFunction((x) => document.getElementById("toast").textContent.includes(x), t, { timeout: 8000 }).then(() => true, () => false);
}
async function waitRow(q) {
  for (let i = 0; i < 50; i++) { const r = await fake.sql(q); if (r.rows.length) return r.rows; await new Promise((r) => setTimeout(r, 100)); }
  return [];
}
async function closeSheet(p) { await p.evaluate(() => { const o = document.getElementById("ov"); if (!o.classList.contains("hide")) o.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); }
async function openTab(p, t) { await closeSheet(p); await p.click(`nav [data-v="${t}"]`); }
async function syncNow(p) { await p.reload(); await p.waitForSelector("nav button"); await p.waitForTimeout(800); }
async function openBanks(p) { await p.evaluate(() => document.querySelectorAll("#bgrp details").forEach((d) => { d.open = true; })); await p.waitForTimeout(50); }

/* In der Aktionsliste wischen: dir 1 = nach rechts (weiter), -1 = nach links (zurück) */
async function swipe(page, text, dir) {
  const b = await page.locator("#p-todo .swr", { hasText: text }).boundingBox();
  const x0 = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x0 + dir * i * 18, y);
  await page.mouse.up(); await page.waitForTimeout(500);
}
async function stageOf(page, bank) { return page.evaluate((b) => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === b).stage, bank); }

function minus2(s) { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() - 2); return iso(d); }
try {
  console.log("Zwei Konten");
  const A = await person("Anna", "Admin", "anna@test.de");
  const B = await person("Ben", "Beispiel", "ben@test.de");
  const profs = await waitRow("select 1 from public.profiles where first_name in ('Anna','Ben') having count(*) = 2");
  ok(profs.length === 1, "Beide Profile mit Namen in der Datenbank");
  await fake.sql("update public.profiles set is_admin = true where first_name = 'Anna'");
  await syncNow(A.page);

  console.log("Freunde");
  await openTab(B.page, "acc");
  ok(await B.page.locator('#p-acc [data-a="friends"]').count() === 0, "Freunde stehen nicht mehr im Konto, nur in der Community");
  await openTab(B.page, "com");
  await B.page.click('#p-com [data-a="friends"]');
  await B.page.fill("#frq", "Ann");
  await B.page.waitForSelector('#frr [data-a="follow"]');
  ok((await B.page.textContent("#frr")).includes("Anna Admin"), "Suche findet Anna über den Namen");
  ok(!(await B.page.textContent("#frr")).includes("anna@test.de"), "E-Mail-Adressen sind in der Suche nicht sichtbar");
  await B.page.click('#frr [data-a="follow"]');
  ok(await toastHas(B.page, "Anfrage gesendet"), "Anfrage gesendet");
  await syncNow(A.page);
  ok(await A.page.locator('nav [data-v="com"] .dot, nav [data-v="com"][aria-label*="neue Anfrage"]').count() === 1, "Neue Anfrage: Hinweis am Tab Community");
  await openTab(A.page, "com");
  ok((await A.page.textContent('#p-com [data-a="friends"]')).includes("1 neue Anfrage"), "Anna sieht die neue Anfrage in der Community");
  await A.page.click('#p-com [data-a="friends"]');
  await A.page.click('#sheet [data-a="accept"]');
  ok(await toastHas(A.page, "befreundet"), "Anna nimmt an");
  await closeSheet(A.page);

  console.log("Aktion melden und freigeben");
  await syncNow(B.page);
  await openTab(B.page, "todo");
  await B.page.click('#p-todo [data-a="offers"]');
  await B.page.click('#sheet [data-a="submit"]');
  await B.page.fill('#sheet [data-f="bank"]', "Neue Bank");
  await B.page.fill('#sheet [data-f="amount"]', "120");
  await B.page.fill('#sheet [data-f="cond"]', "Girokonto mit 2 Geldeingängen");
  await B.page.click('#sheet [data-a="dosubmit"]');
  ok((await B.page.textContent("#err")).includes("Sperrfrist"), "Ohne Sperrfrist geht die Meldung nicht raus (leer hieß bisher: keine)");
  await closeSheet(B.page); await B.page.waitForSelector("#ov.hide", { state: "attached" });
  await B.page.click('#p-todo [data-a="offers"]');
  await B.page.click('#sheet [data-a="submit"]');
  ok(await B.page.locator("#subdraft").count() === 1 && await B.page.inputValue('#sheet [data-f="bank"]') === "Neue Bank" && await B.page.inputValue('#sheet [data-f="amount"]') === "120", "Aus Versehen geschlossen: Entwurf ist wieder da");
  await B.page.fill('#sheet [data-f="lock"]', "12");
  await B.page.fill('#sheet [data-f="minAge"]', "30");
  await B.page.fill('#sheet [data-f="maxAge"]', "25");
  await B.page.click('#sheet [data-a="dosubmit"]');
  ok((await B.page.textContent("#err")).includes("Mindestalter"), "Mindestalter über Höchstalter wird abgelehnt");
  await B.page.fill('#sheet [data-f="minAge"]', "18");
  await B.page.fill('#sheet [data-f="maxAge"]', "");
  await B.page.fill('#sheet [data-f="link"]', "javascript:alert(1)");
  await B.page.click('#sheet [data-a="dosubmit"]');
  ok((await B.page.textContent("#err")).includes("https://"), "Gefährlicher Link wird abgelehnt");
  await B.page.fill('#sheet [data-f="link"]', "https://example.com/aktion");
  await B.page.click('#sheet [data-a="dosubmit"]');
  await B.page.waitForSelector('#sheet [data-a="startnew"]');
  ok(true, "Meldung eingereicht");
  await B.page.click('#sheet [data-a="close"]');
  await openTab(B.page, "acc");
  ok((await B.page.textContent("#p-acc")).includes("In Prüfung"), "Ben sieht seine Meldung als „In Prüfung“");
  ok(await B.page.locator('#p-acc [data-a="admin"]').count() === 0, "Ben hat keinen Admin-Bereich");

  await openTab(A.page, "acc");
  await A.page.click('#p-acc [data-a="admin"]');
  await A.page.waitForSelector('#sheet [data-a="approve"]');
  ok((await sheetText(A.page)).includes("von Ben Beispiel"), "Anna sieht die Meldung mit Namen");
  ok((await sheetText(A.page)).includes("Keine Quelle angegeben") && await A.page.locator('#sheet [data-a="offeredit"]').count() === 1, "Admin sieht fehlende Quelle und kann die Meldung bearbeiten");
  await A.page.click('#sheet [data-a="offeredit"]');
  ok(await A.page.inputValue('#sheet [data-f="bank"]') === "Neue Bank" && (await sheetText(A.page)).includes("Meldung bearbeiten"), "Bearbeiten öffnet die Meldung mit allen Angaben");
  await A.page.fill('#sheet [data-f="source"]', "https://example.com/quelle");
  await A.page.click('#sheet [data-a="dosubmit"]');
  await A.page.waitForSelector('#sheet [data-a="approve"]');
  ok((await sheetText(A.page)).includes("Quelle prüfen") && (await waitRow("select 1 from public.offers where bank = 'Neue Bank' and status = 'review' and source = 'https://example.com/quelle' and lock_months = 12")).length === 1, "Gespeichert, bleibt in Prüfung, zurück im Admin-Bereich");
  await A.page.click('#sheet [data-a="approve"]');
  ok(await toastHas(A.page, "Freigegeben"), "Anna gibt frei");

  console.log("Zinsen pflegen");
  await A.page.waitForSelector('#sheet [data-f="rbank"]');
  await A.page.fill('#sheet [data-f="rbank"]', "Zinsbank");
  await A.page.fill('#sheet [data-f="rr"]', "3,1");
  await A.page.fill('#sheet [data-f="rn"]', "6");
  await A.page.click('#sheet [data-a="rateadd"]');
  ok(await toastHas(A.page, "Zins eingetragen"), "Zins eingetragen");
  await closeSheet(A.page);

  console.log("Admin bearbeitet eine Aktion");
  await syncNow(A.page);
  await openTab(A.page, "todo");
  await A.page.click('#p-todo [data-a="offers"]');
  await A.page.locator('#sheet [data-a="offer"]', { hasText: "Neue Bank" }).click();
  await A.page.click('#sheet [data-a="offeredit"]');
  await A.page.fill('#sheet [data-f="amount"]', "130");
  await A.page.fill('#sheet [data-f="keepM"]', "0");
  await A.page.fill('#sheet [data-f="payDate"]', "2027-05-31");
  // Bedingungs-Bausteine zusammenklicken
  await A.page.selectOption('#sheet [data-f="pt"]', "geld");
  await A.page.fill('#sheet [data-f="pn"]', "2");
  await A.page.check('#sheet [data-f="pmon"]');
  await A.page.fill('#sheet [data-f="pmin"]', "700");
  await A.page.click('#sheet [data-a="padd"]');
  await A.page.selectOption('#sheet [data-f="pt"]', "sonst");
  await A.page.click('#sheet [data-a="padd"]');
  ok((await A.page.textContent("#perr")).includes("Sonstiges"), "„Sonstiges“ ohne Text wird abgelehnt");
  await A.page.selectOption('#sheet [data-f="pt"]', "login");
  await A.page.click('#sheet [data-a="padd"]');
  ok((await A.page.textContent("#sparts")).includes("Geldeingang ab 700 € in 2 Monaten") && (await A.page.textContent("#sparts")).includes("Login in die App"), "Bausteine erscheinen in der Liste");
  await A.page.fill('#sheet [data-f="fee"]', "4,90");
  await A.page.fill('#sheet [data-f="freeIn"]', "700");
  await A.page.fill('#sheet [data-f="freeAge"]', "28");
  await A.page.check('#sheet [data-f="freeEdu"]');
  await A.page.fill('#sheet [data-f="feeNote"]', "Oder 3 Zahlungen mit <b>Apple Pay</b> im Monat.");
  await A.page.selectOption('#sheet [data-f="lockScope"]', "konto");
  await A.page.selectOption('#sheet [data-f="lockGroup"]', "nein");
  await A.page.fill('#sheet [data-f="code"]', "NEU2026");
  await A.page.selectOption('#sheet [data-f="ident"]', "video");
  await A.page.selectOption('#sheet [data-f="refCombo"]', "nein");
  await A.page.fill('#sheet [data-f="source"]', "https://example.com/bedingungen");
  await A.page.fill('#sheet [data-f="refBonus"]', "40");
  await A.page.fill('#sheet [data-f="refDays"]', "14");
  await A.page.selectOption('#sheet [data-f="refWhen"]', "bedingungen");
  await A.page.selectOption('#sheet [data-f="pfor"]', "w");
  await A.page.selectOption('#sheet [data-f="pt"]', "karte");
  await A.page.fill('#sheet [data-f="pn"]', "2");
  await A.page.click('#sheet [data-a="padd"]');
  ok((await A.page.textContent("#swparts")).includes("2 Kartenzahlungen") && !(await A.page.textContent("#sparts")).includes("Kartenzahlung"), "Zusätzliche Werber-Bedingung landet in der eigenen Liste");
  await A.page.click('#sheet [data-a="dosubmit"]');
  ok(await toastHas(A.page, "Gespeichert"), "Anna ändert die Prämie");
  ok((await waitRow("select 1 from public.offers where bank = 'Neue Bank' and amount = 130 and keep_months = 0 and payout_date = '2027-05-31' and cond_months is null")).length === 1, "Änderung samt Fristen in der Datenbank (leer bleibt leer, 0 bleibt 0)");
  ok((await waitRow("select 1 from public.offers where bank = 'Neue Bank' and jsonb_array_length(parts) = 2 and parts->0->>'t' = 'geld' and (parts->0->>'mon')::boolean")).length === 1, "Bausteine in der Datenbank");
  ok((await sheetText(A.page)).includes("Was du tun musst"), "Bausteine stehen in der Aktion");
  ok((await waitRow("select 1 from public.offers where bank = 'Neue Bank' and fee = 4.90 and free_in = 700 and free_age = 28 and free_edu")).length === 1, "Kontoführung in der Datenbank");
  ok((await sheetText(A.page)).includes("Kostenlos ab 700 € Geldeingang im Monat oder unter 28 Jahren in Schule, Ausbildung oder Studium, sonst 4,90 € im Monat."), "Aktion zeigt, wann das Konto kostenlos ist");
  ok((await sheetText(A.page)).includes("<b>Apple Pay</b>"), "Hinweis zur Kontoführung wird als Text angezeigt, nicht als HTML");
  ok((await waitRow("select 1 from public.offers where bank = 'Neue Bank' and promo_code = 'NEU2026' and ident = 'video' and ref_combo = false and lock_scope = 'konto' and lock_group = false and checked_at is not null")).length === 1, "Angaben zum Antrag in der Datenbank");
  const ot = await sheetText(A.page);
  ok(["Wer darf mitmachen", "Was du tun musst", "Was du bekommst", "Wichtig beim Antrag"].every((x) => ot.includes(x)), "Aktion zeigt die vier Blöcke");
  ok(ot.includes("NEU2026") && ot.includes("nur mit Video-Ident") && ot.includes("Nicht mit Kunden werben Kunden kombinierbar") && ot.includes("nur ein Girokonto zählt"), "Aktionscode, Legitimation, Werben und Neukunden-Regel stehen da");
  ok((await sheetText(A.page)).includes("bis zur Prämie") && (await sheetText(A.page)).includes("31.05.2027"), "Fristen stehen in der Aktion");
  ok((await waitRow("select 1 from public.offers where bank = 'Neue Bank' and ref_bonus = 40 and ref_days = 14 and ref_when = 'bedingungen' and ref_parts->0->>'t' = 'karte' and jsonb_array_length(parts) = 2")).length === 1, "Werber-Prämie in der Datenbank, getrennt von den Bausteinen");
  ok(ot.includes("Werber bekommt") && ot.includes("40,00 €") && ot.includes("zusätzlich: 2 Kartenzahlungen") || (await sheetText(A.page)).includes("zusätzlich: 2 Kartenzahlungen"), "Aktion zeigt die Werber-Prämie");
  await closeSheet(A.page);

  console.log("Schufa-Hinweis und Häufige Fragen");
  await openTab(A.page, "todo");
  await A.page.click('#p-todo [data-a="offers"]');
  const kb = A.page.locator('#sheet [data-a="offer"]', { hasText: "Kartenbank" });
  ok((await kb.locator(".tg.wa").textContent()).includes("Kredit"), "Kreditkarten-Aktion ist als Schufa · Kredit markiert");
  ok(await A.page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).locator(".tg.wa").count() === 0, "Aktion ohne Kredit hat keine Kredit-Markierung");
  await kb.click();
  ok((await A.page.textContent("#sheet .hint")).includes("Kreditkarte oder Dispo"), "Detail zeigt Schufa-Hinweis für Kreditkarte");
  await A.page.click('#sheet [data-a="faq"]');
  await A.page.waitForSelector("#sheet #fq-score[open]");
  ok((await A.page.textContent("#sheet #fq-score")).includes("28 Tagen"), "„Mehr zur Schufa“ öffnet die passende Frage");
  await A.page.click('#sheet .back[data-a="offer"]');
  await A.page.waitForSelector('#sheet [data-a="choose"]');
  ok(true, "Zurück zur Aktion");
  await closeSheet(A.page);

  console.log("Werbelink nach Prämie teilen");
  await openTab(A.page, "todo");
  await A.page.click('#p-todo [data-a="offers"]');
  await A.page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).click();
  await A.page.click('#sheet [data-a="choose"]');
  await A.page.waitForTimeout(500);
  if (await A.page.locator('#ov:not(.hide)').count()) await A.page.click('#sheet [data-a="pick"][data-v=""]').catch(() => {});
  await openTab(A.page, "todo");
  await A.page.locator("#p-todo .it", { hasText: "Testbank" }).click();
  await A.page.click('#sheet [data-a="editdata"]');
  ok(await A.page.locator("#sheet #lockd").count() === 1 && await A.page.locator('#sheet [data-f="bank"], #sheet [data-f="amount"], #sheet [data-f="cond"]').count() === 0, "Pool-Aktion: Bank, Prämie und Bedingung sind nicht änderbar");
  ok(await A.page.locator('#sheet [data-f="sd"]').count() === 1, "Eigener Fortschritt bleibt änderbar");
  await closeSheet(A.page);
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Testbank", 1);
  const T0 = iso(new Date()), item = () => A.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Testbank"));
  let it = await item();
  ok(it.opened === T0 && it.frist === minus2(iso(addM(T0, 4))) && !(it.est || {}).frist, `Konto eröffnet: Frist für die Bedingungen = 4 Monate minus 2 Tage (${it.frist})`);
  /* Gleich nach der Eröffnung: eigenen Werbelink teilen */
  await A.page.waitForSelector('#sheet [data-a="brefsave"]');
  const pop = await sheetText(A.page);
  ok(pop.includes("Konto eröffnet") && pop.includes("Jetzt selbst werben"), "Nach „Konto eröffnet“ kommt die Werbelink-Eingabe");
  ok(["Link für alle", "Code für alle", "Eigener Link je Person", "Eigener Code je Person", "Nachträglich melden", "Angabe beim Antrag"].every((t) => pop.includes(t)) && pop.includes("Später"),
    "Dieselben Werbe-Arten wie unter Konto → Deine Banken, Link und Code getrennt");
  await A.page.click('#sheet [data-a="brefkind"][data-v="code"]');
  ok(await A.page.locator('#sheet [data-f="bcode"][placeholder*="MAX123"]').count() === 1, "Code für alle: Feld für den Werbecode");
  await A.page.fill('#sheet [data-f="bcode"]', "https://example.com/werben/anna");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await A.page.textContent("#sheet #err")).includes("Das ist ein Link"), "Link im Code-Feld: Hinweis auf „Link für alle“");
  await A.page.click('#sheet [data-a="brefkind"][data-v="link"]');
  ok((await A.page.inputValue('#sheet [data-f="bcode"]')) === "https://example.com/werben/anna", "Beim Wechsel der Art bleibt die Eingabe stehen");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok(await toastHas(A.page, "Werbelink für Testbank gespeichert"), "Anna teilt ihren Werbelink schon nach der Eröffnung");
  ok((await waitRow("select 1 from public.bank_refs where bank = 'Testbank' and code = 'https://example.com/werben/anna'")).length === 1, "Gespeichert für die Bank, wie unter Konto → Deine Banken");
  ok((await waitRow("select 1 from public.openings e join public.profiles p on p.id = e.user_id where p.first_name = 'Anna'")).length === 1, "Eröffnung in der Datenbank");
  ok((await fake.sql("select 1 from public.completions")).rows.length === 0, "Teilen zählt noch nicht als geschafft");
  await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
  /* Auch bei einer eigenen Aktion (ohne Pool) kommt nach „Konto eröffnet“ die Seite „Werben bei …“ */
  await A.page.click('.add[data-a="offers"]');
  await A.page.click('#sheet [data-a="custom"]');
  await A.page.fill('#sheet [data-f="bank"]', "Eigenbank");
  await A.page.fill('#sheet [data-f="amount"]', "50");
  await A.page.click('#sheet [data-a="save"]');
  /* Die Bank wirbt mit einem eigenen Code je Person (bank_info.ref_code, 0021): so vorausgewählt */
  await fake.sql("insert into public.bank_info (bank, ref_kind, ref_code) values ('Eigenbank', 'einzeln', true)");
  await syncNow(A.page);
  await openTab(A.page, "todo");
  await swipe(A.page, "Eigenbank", 1);
  ok(await A.page.waitForSelector('#sheet [data-a="brefsave"][data-v="Eigenbank"]', { timeout: 5000 }).then(() => true, () => false) && (await sheetText(A.page)).includes("Konto eröffnet"),
    "Eigene Aktion: nach „Konto eröffnet“ direkt die Werbelink-Seite der Bank");
  ok((await A.page.textContent("#sheet .ch.on")).includes("Eigener Code je Person"), "Bank wirbt mit Codes je Person: „Eigener Code je Person“ vorausgewählt");
  await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Eigenbank", -1); await swipe(A.page, "Eigenbank", 1);
  ok(await A.page.waitForSelector('#sheet [data-a="brefsave"][data-v="Eigenbank"]', { timeout: 5000 }).then(() => true, () => false), "Zurück und wieder eröffnet: Seite kommt wieder");
  await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Eigenbank", -1); await swipe(A.page, "Eigenbank", -1);
  ok(await A.page.locator("#p-todo .swr", { hasText: "Eigenbank" }).count() === 0, "Eigene Aktion wieder entfernt");
  const stepOnce = async () => { await A.page.click('#sheet [data-a="step"]'); await A.page.waitForTimeout(200); };
  await A.page.locator("#p-todo .it", { hasText: "Testbank" }).click();
  ok(await A.page.locator('#sheet [data-a="step"]').count() === 1 && (await A.page.textContent("#sheet")).includes("Sind alle 3 geschafft"), "Bedingungen: Hinweis, erst alle Schritte abzuhaken");
  await stepOnce(); await stepOnce();
  await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Testbank", 1);
  it = await item();
  ok(it.stage === 1 && it.sd === 2 && (await A.page.textContent("#toast")).includes("2 von 3"), "Nach rechts wischen geht erst, wenn alle Bedingungen erfüllt sind");
  await swipe(A.page, "Testbank", -1);
  it = await item();
  ok(it.stage === 0 && it.sd === 0, "Zurück auf „Konto eröffnen“ setzt die erfüllten Bedingungen zurück");
  await A.page.click("#toast .tact");
  it = await item();
  ok(it.stage === 1 && it.sd === 2, "Rückgängig stellt den Stand wieder her");
  await swipe(A.page, "Testbank", -1);
  await swipe(A.page, "Testbank", 1);
  ok((await item()).sd === 0, "Erneut eröffnet: Bedingungen beginnen bei 0");
  await A.page.locator("#p-todo .it", { hasText: "Testbank" }).click();
  await stepOnce(); await stepOnce(); await stepOnce();
  ok(await A.page.locator('#sheet [data-a="step"]').count() === 0, "Alle 3 Schritte abgehakt");
  await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Testbank", 1);
  it = await item();
  ok(it.payout === iso(addM(T0, 5)), `Bedingungen erfüllt: Prämie erwartet nach 5 Monaten (${it.payout})`);
  await A.page.click("#p-todo .wfold summary"); // „Auf Prämie warten“ steht unter „Warten“
  await swipe(A.page, "Testbank", 1);
  it = await item();
  ok(it.cancel === iso(addM(T0, 12)), `Prämie erhalten: kündigen ab 12 Monaten nach Eröffnung (${it.cancel})`);
  await A.page.waitForSelector('#sheet [data-a="close"]');
  ok((await sheetText(A.page)).includes("Prämie erhalten"), "Glückwunsch nach erhaltener Prämie");
  ok(await A.page.locator("#sheet #paypal").count() === 0 && await A.page.locator('#sheet [data-a="brefsave"]').count() === 0 && !(await item()).sp, "Admin: keine Spenden-Anfrage (und keine Werbelink-Eingabe mehr)");
  ok((await waitRow("select 1 from public.completions c join public.profiles p on p.id = c.user_id where p.first_name = 'Anna'")).length === 1, "Abschluss in der Datenbank");
  /* Doch nicht bekommen: Schritt zurück nimmt „geschafft“ zurück, erneut abhaken trägt es wieder ein */
  await closeSheet(A.page);
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(A.page, "Testbank", -1);
  ok(await toastHas(A.page, "Warten auf Prämie"), "Schritt zurück auf „Warten auf Prämie“");
  let gone = false;
  for (let i = 0; i < 40 && !gone; i++) { gone = (await fake.sql("select 1 from public.completions")).rows.length === 0; if (!gone) await new Promise((r) => setTimeout(r, 100)); }
  ok(gone, "Abschluss ist aus der Datenbank wieder raus");
  await A.page.waitForTimeout(100);
  await swipe(A.page, "Testbank", 1);
  ok((await waitRow("select 1 from public.completions c join public.profiles p on p.id = c.user_id where p.first_name = 'Anna'")).length === 1, "Wieder nach rechts gewischt: Abschluss wieder da");

  console.log("Werbelink nutzen");
  await syncNow(B.page);
  await openTab(B.page, "todo");
  await B.page.click('#p-todo [data-a="offers"]');
  const bOffers = await B.page.locator('#sheet [data-a="offer"]').allTextContents();
  ok(bOffers.some((t) => t.includes("Neue Bank")), "Freigegebene Meldung steht im Pool");
  await B.page.locator('#sheet [data-a="offer"]', { hasText: "Testbank" }).click();
  await B.page.click('#sheet [data-a="choose"]');
  await B.page.waitForSelector('#sheet [data-a="pick"]:not([data-v=""])');
  const pick = await sheetText(B.page);
  ok(pick.includes("Anna Admin") && pick.includes("Prämio-Team"), "Ben sieht Annas Link als Empfehlung");
  await B.page.click('#sheet [data-a="pick"]:not([data-v=""])');
  await B.page.waitForSelector("#sheet .codebox");
  ok((await sheetText(B.page)).includes("https://example.com/werben/anna"), "Ben bekommt Annas Werbelink angezeigt");
  ok((await waitRow("select 1 from public.ref_uses u join public.profiles p on p.id = u.user_id where p.first_name = 'Ben'")).length === 1, "Werbung in der Datenbank vermerkt");
  await B.page.click('#sheet [data-a="close"]');
  await B.page.waitForSelector("#ov.hide", { state: "attached" });
  /* Zurück in die Aktionsliste gibt den Werbelink frei, Rückgängig nimmt ihn wieder */
  await swipe(B.page, "Testbank", -1);
  let freed = false;
  for (let i = 0; i < 40 && !freed; i++) { freed = (await fake.sql("select 1 from public.ref_uses")).rows.length === 0; if (!freed) await new Promise((r) => setTimeout(r, 100)); }
  ok(freed, "Zurück in die Aktionsliste: Werbelink-Platz wird frei");
  await B.page.click("#toast .tact");
  ok((await waitRow("select 1 from public.ref_uses u join public.profiles p on p.id = u.user_id where p.first_name = 'Ben'")).length === 1, "Rückgängig: Werbelink wieder vermerkt");

  console.log("Werber-Prämie");
  await fake.sql("update public.offers set ref_bonus = 25, ref_when = 'eroeffnung', ref_days = 10 where bank = 'Testbank'");
  await syncNow(B.page);
  await openTab(B.page, "todo");
  await swipe(B.page, "Testbank", 1);
  await B.page.waitForSelector('#sheet [data-a="brefsave"]');
  await closeSheet(B.page); await B.page.waitForSelector("#ov.hide", { state: "attached" });
  ok((await waitRow("select 1 from public.ref_uses u join public.profiles p on p.id = u.user_id where p.first_name = 'Ben' and u.ref_ok_at = current_date")).length === 1,
    "Ben eröffnet: „für den Werber erfüllt“ steht in der Datenbank");
  {
    const due = new Date(); due.setDate(due.getDate() + 11);
    const dueTxt = String(due.getDate()).padStart(2, "0") + "." + String(due.getMonth() + 1).padStart(2, "0") + "." + due.getFullYear();
    await syncNow(A.page);
    await openTab(A.page, "acc");
    const acc = await A.page.textContent("#p-acc");
    ok(acc.includes("Werber-Prämien") && acc.includes("1 offen") && acc.includes("Ben") && acc.includes("erwartet am " + dueTxt), `Anna sieht, wann ihre Werber-Prämie kommt (${dueTxt})`);
    /* Werben pausieren: Kündigen ab in 12 Monaten, Werber-Prämie 10 Tage nach der Eröffnung → 24 Tage vorher raus */
    const ann = await A.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Testbank"));
    const pz = new Date(ann.cancel + "T00:00:00"); pz.setDate(pz.getDate() - 24);
    const pzIso = iso(pz), pzTxt = String(pz.getDate()).padStart(2, "0") + "." + String(pz.getMonth() + 1).padStart(2, "0") + "." + pz.getFullYear();
    const pause = () => fake.sql("select to_char(pause_from, 'YYYY-MM-DD') d from public.ref_pauses r join public.profiles p on p.id = r.user_id where p.first_name = 'Anna' and r.bank = 'Testbank'");
    let pr = [];
    for (let i = 0; i < 40 && !(pr.length && pr[0].d === pzIso); i++) { pr = (await pause()).rows; if (!(pr.length && pr[0].d === pzIso)) await new Promise((r) => setTimeout(r, 100)); }
    ok(pr.length === 1 && pr[0].d === pzIso, `Werbelink pausiert rechtzeitig vor „Kündigen ab“ (${pzIso})`);
    await fake.sql("insert into public.bank_info (bank, cancel_url) values ('Testbank', 'https://bank.example/kuendigen')");
    await syncNow(A.page);
    await openTab(A.page, "todo");
    await A.page.click("#p-todo .wfold summary").catch(() => {});
    await A.page.locator("#p-todo .it", { hasText: "Testbank" }).click();
    let st = await sheetText(A.page);
    ok(st.includes("Ab " + pzTxt + " sehen deine Freunde deinen Werbelink"), "Aktion sagt, ab wann der Werbelink pausiert");
    ok(await A.page.locator('#sheet a[href="https://bank.example/kuendigen"]').count() === 1 && st.includes("kündigst du hier"), "Link zur Kündigungsseite der Bank");
    await A.page.click('#sheet [data-a="keep"]');
    let gonePause = false;
    for (let i = 0; i < 40 && !gonePause; i++) { gonePause = (await pause()).rows.length === 0; if (!gonePause) await new Promise((r) => setTimeout(r, 100)); }
    ok(gonePause && (await sheetText(A.page)).includes("Du behältst dein Konto"), "„Ich behalte das Konto“ hebt die Pause auf");
    await A.page.click('#sheet [data-a="keep"]');
    pr = [];
    for (let i = 0; i < 40 && !pr.length; i++) { pr = (await pause()).rows; if (!pr.length) await new Promise((r) => setTimeout(r, 100)); }
    ok(pr.length === 1, "„Ich kündige doch“ pausiert wieder");
    /* Kündigen, obwohl Bens Werbung noch läuft: Hinweis */
    await A.page.click('#sheet [data-a="close"]').catch(() => {});
    await closeSheet(A.page); await A.page.waitForSelector("#ov.hide", { state: "attached" });
    await swipe(A.page, "Testbank", 1);
    await A.page.waitForSelector('#sheet [data-a="cancelok"]');
    st = await sheetText(A.page);
    ok(st.includes("Noch nicht kündigen?") && st.includes("Ben") && st.includes("Prämie erwartet am " + dueTxt), "Hinweis beim Kündigen: Über dich wurde vor kurzem geworben");
    await A.page.click('#sheet [data-a="close"]');
    await A.page.waitForSelector("#ov.hide", { state: "attached" });
    ok((await A.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Testbank").stage)) === 3, "„Noch warten“: Konto bleibt offen");
    console.log("Nachfrage zur Werber-Prämie");
    {
      const LS = () => A.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")));
      const synced = () => A.page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem("praemien-planer-v2")); return s._sync && !s._sync.dirty; });
      await fake.sql("update public.ref_uses u set ref_ok_at = current_date - 11 from public.profiles p where p.id = u.user_id and p.first_name = 'Ben'");
      await syncNow(A.page);
      await A.page.waitForSelector('#sheet [data-a="wpnein"]', { timeout: 8000 });
      let st = await sheetText(A.page);
      ok(st.includes("Ist deine Werber-Prämie da?") && st.includes("Ben") && st.includes("Testbank") && st.includes("25 €"), "Beim Öffnen fragt Prämio, ob die Werber-Prämie da ist");
      await A.page.click('#sheet [data-a="wpnein"]');
      ok(await toastHas(A.page, "in drei Tagen"), "„Noch nicht“: Prämio fragt in drei Tagen nochmal");
      const ask = Object.values((await LS()).wpAsk || {});
      ok(ask.length === 1 && ask[0].n === 1 && ask[0].last === iso(new Date()), "Antwort „noch nicht“ ist gemerkt");
      await synced();
      ok((await fake.sql("select 1 from public.user_state where (data->'wpAsk') is not null")).rows.length === 1, "Antwort ist im Konto gespeichert (für die Benachrichtigungen)");
      await syncNow(A.page); await A.page.waitForTimeout(2000);
      ok(await A.page.locator("#ov.hide").count() === 1, "Am selben Tag fragt Prämio nicht nochmal");
      /* Drei Tage später: wieder fragen. Ja trägt die Werber-Prämie mit dem Betrag aus den Bedingungen ein. */
      await A.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("praemien-planer-v2")); const k = Object.keys(s.wpAsk)[0]; const d = new Date(); d.setDate(d.getDate() - 3); s.wpAsk[k].last = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); localStorage.setItem("praemien-planer-v2", JSON.stringify(s)); });
      await syncNow(A.page);
      await A.page.waitForSelector('#sheet [data-a="wpja"]', { timeout: 8000 });
      ok(true, "Drei Tage nach „noch nicht“ fragt Prämio wieder");
      await A.page.click('#sheet [data-a="wpja"]');
      await A.page.waitForSelector('#sheet [data-a="close"]');
      ok((await sheetText(A.page)).includes("Werber-Prämie eingetragen"), "„Ja, ist da“: Prämio trägt die Werber-Prämie ein");
      let s2 = await LS();
      ok((s2.wp || []).length === 1 && s2.wp[0].amount === 25 && s2.wp[0].recv === iso(new Date()) && !Object.keys(s2.wpAsk || {}).length, "Betrag aus den Bedingungen und heutiges Datum gespeichert");
      await A.page.click('#sheet [data-a="close"]');
      await A.page.waitForSelector("#ov.hide", { state: "attached" });
      /* Für den Ablauf unten wieder löschen */
      await openTab(A.page, "acc");
      await A.page.click('#p-acc [data-fold="wb"] summary');
      await A.page.click('#p-acc [data-a="wpgot"]');
      await A.page.click('#sheet [data-a="wpdel"]'); await A.page.click('#sheet [data-a="wpdel"]');
      await A.page.waitForSelector("#ov.hide", { state: "attached" });
      ok(!((await LS()).wp || []).length, "Werber-Prämie lässt sich wieder löschen");
      await A.page.click('#p-acc [data-fold="wb"] summary');
    }
    await openTab(A.page, "acc");
    const gotOf = async () => Number((await A.page.textContent("#p-acc .bw .bh b")).replace(/[^\d,]/g, "").replace(",", "."));
    const got0 = await gotOf();
    ok(!(await A.page.locator('#p-acc [data-a="wpgot"]').isVisible()), "Werber-Prämien sind erst zugeklappt");
    await A.page.click('#p-acc [data-fold="wb"] summary');
    await A.page.click('#p-acc [data-a="wpgot"]');
    ok(await A.page.inputValue('#sheet [data-f="wamt"]') === "25", "Betrag aus den Bedingungen ist vorausgefüllt");
    await A.page.click('#sheet [data-a="wpsave"]');
    await A.page.waitForSelector('#sheet [data-a="close"]');
    ok((await sheetText(A.page)).includes("Werber-Prämie erhalten") && await A.page.locator("#sheet #paypal").count() === 0, "Werber-Prämie erhalten (Admin: ohne Spenden-Anfrage)");
    await A.page.click('#sheet [data-a="close"]');
    const wp = await A.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).wp || []);
    ok(wp.length === 1 && wp[0].amount === 25 && !wp[0].sp, "Werber-Prämie gespeichert");
    ok((await A.page.textContent("#p-acc")).includes("Mit Prämio verdient"), "Konto zeigt, was man mit Prämio verdient hat");
    ok(await gotOf() === got0 + 25, "Werber-Prämie zählt zu „Erhalten in “ (Freigrenze)");

    console.log("Übersicht der eigenen Prämien");
    ok(await A.page.locator("#p-acc .grp.verd > details.kfold").count() === 2 && (await A.page.textContent("#p-acc .grp.verd .kv.tot")).includes("Mit Prämio verdient"), "Eigene Prämien und Werber-Prämien stecken aufklappbar in der Summen-Kachel");
    await A.page.click('#p-acc [data-fold="pr"] summary');
    const prs = A.page.locator('#p-acc [data-fold="pr"]');
    ok(await prs.locator('[data-a="edit"]', { hasText: "Testbank" }).isVisible(), "„Deine Prämien“ klappt auf und zeigt die erhaltene Prämie aus der Aktion");
    await prs.locator('[data-a="prnew"]').click();
    await A.page.fill('#sheet [data-f="pbank"]', "Fremdbank");
    await A.page.fill('#sheet [data-f="pamt"]', "40");
    const fut = new Date(); fut.setDate(fut.getDate() + 5);
    await A.page.fill('#sheet [data-f="precv"]', fut.toISOString().slice(0, 10));
    await A.page.click('#sheet [data-a="prsave"]');
    ok((await A.page.textContent("#err")).includes("Zukunft"), "Prämie mit Datum in der Zukunft geht nicht");
    await A.page.fill('#sheet [data-f="precv"]', new Date().toISOString().slice(0, 10));
    await A.page.click('#sheet [data-a="prsave"]');
    await A.page.waitForSelector('#sheet [data-a="close"]');
    ok((await sheetText(A.page)).includes("Prämie eingetragen"), "Eigene Prämie eingetragen");
    await A.page.click('#sheet [data-a="close"]');
    await A.page.waitForSelector("#ov.hide", { state: "attached" });
    ok((await prs.textContent()).includes("Fremdbank") && (await prs.textContent()).includes("selbst eingetragen"), "Eingetragene Prämie steht in der Übersicht");
    ok(await gotOf() === got0 + 65, "Eingetragene Prämie zählt zur Freigrenze");
    await A.page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem("praemien-planer-v2")); return s._sync && !s._sync.dirty; });
    const cloud = await fake.sql("select data->'pr' pr, data->'wp' wp from public.user_state where data->'pr' is not null");
    ok(cloud.rows.length === 1 && cloud.rows[0].pr[0].bank === "Fremdbank" && cloud.rows[0].wp[0].amount === 25, "Eingetragene Prämien und Werber-Prämien sind im Konto gespeichert");
    await prs.locator('[data-a="prgot"]').click();
    await A.page.click('#sheet [data-a="prdel"]'); await A.page.click('#sheet [data-a="prdel"]');
    await A.page.waitForSelector("#ov.hide", { state: "attached" });
    ok(await gotOf() === got0 + 25, "Eingetragene Prämie lässt sich löschen");
  }

  console.log("Werbelink-Portfolio");
  await openTab(A.page, "acc");
  await A.page.click('#p-acc [data-a="hnew"]');
  await A.page.fill('#sheet [data-f="bank"]', "Neue Bank");
  await A.page.click('#sheet [data-a="hadd"]');
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await openBanks(A.page);
  ok(await A.page.locator('#p-acc [data-a="bref"][data-v="Neue Bank"]').count() === 1, "Unter jeder Bank in „Deine Banken“: Werbelink hinzufügen");
  await A.page.click('#p-acc [data-a="bref"][data-v="Neue Bank"]');
  await A.page.fill('#sheet [data-f="bcode"]', "javascript:alert(1)");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await A.page.textContent("#sheet #err")).includes("https://"), "Gefährlicher Bank-Link wird abgelehnt");
  await A.page.fill('#sheet [data-f="bcode"]', "ANNA2026");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await A.page.textContent("#sheet #err")).includes("https://"), "„Link für alle“ verlangt einen Link, Codes gehören zu „Code für alle“");
  await A.page.fill('#sheet [data-f="bcode"]', "https://example.com/neu/anna");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok(await toastHas(A.page, "Werbelink für Neue Bank gespeichert"), "Anna hinterlegt ihren Werbelink für die Bank");
  ok((await waitRow("select 1 from public.bank_refs where bank = 'Neue Bank' and code = 'https://example.com/neu/anna'")).length === 1, "Bank-Werbelink in der Datenbank");
  ok((await A.page.textContent('#p-acc [data-a="bref"][data-v="Neue Bank"]')).includes("example.com"), "Die Bank zeigt jetzt den hinterlegten Link");
  await syncNow(B.page);
  await openTab(B.page, "com");
  await B.page.click('#p-com [data-a="friends"]');
  await B.page.click('#sheet [data-a="who"]');
  await B.page.waitForSelector("#wport .wl");
  const port = await B.page.textContent("#wport");
  ok(port.includes("Neue Bank") && port.includes("example.com"), "Ben sieht im Profil von Anna ihr Werbelink-Portfolio");
  {
    const want = (await fake.sql("select coalesce(sum(o.amount),0)::int as s, (select count(distinct u.user_id)::int from public.ref_uses u join public.ref_links l on l.id = u.ref_id join public.profiles p on p.id = l.user_id where p.first_name = 'Anna' and u.user_id <> l.user_id and (u.status = 'done' or u.opened_at is not null)) as r from public.completions c join public.offers o on o.id = c.offer_id join public.profiles p on p.id = c.user_id where p.first_name = 'Anna'")).rows[0];
    await B.page.waitForFunction(() => { const e = document.querySelector("#whub .hc b"); return e && !e.textContent.includes("…"); });
    const hc = await B.page.textContent("#whub .hc"), he = await B.page.textContent("#whub .hte b");
    ok(hc.includes(want.s.toLocaleString("de-DE") + " €") && hc.includes("mit Prämio verdient"), "Profil: in der Mitte, was Anna insgesamt mit Prämio verdient hat");
    ok(Number(he) === want.r && await B.page.locator("#whub .ht").count() === 5, "Profil: außen der Monat und wie viele Leute Anna geworben hat");
    ok(!(await B.page.textContent("#sheet")).includes("Punkte im"), "Profil: kein Platz/Punkte-Text unter dem Namen");
  }
  await closeSheet(B.page);
  await openTab(B.page, "todo");
  await B.page.click('#p-todo [data-a="offers"]');
  await B.page.locator('#sheet [data-a="offer"]', { hasText: "Neue Bank" }).click();
  await B.page.click('#sheet [data-a="choose"]');
  await B.page.waitForSelector('#sheet [data-a="pick"]:not([data-v=""])');
  ok((await sheetText(B.page)).includes("Werbelink für Neue Bank"), "Bei einer Aktion dieser Bank steht Annas Bank-Link in der Werber-Auswahl");
  await B.page.click('#sheet [data-a="pick"]:not([data-v=""])');
  await B.page.waitForSelector("#sheet .codebox");
  ok((await sheetText(B.page)).includes("https://example.com/neu/anna"), "Ben bekommt den Bank-Link angezeigt");
  ok((await waitRow("select 1 from public.ref_uses u join public.offers o on o.id = u.offer_id where o.bank = 'Neue Bank'")).length === 1, "Auch über den Bank-Link wird die Werbung vermerkt");
  await B.page.click('#sheet [data-a="close"]');
  await B.page.waitForSelector("#ov.hide", { state: "attached" });

  console.log("Werbe-Arten");
  await fake.sql(`insert into public.offers (bank, amount, cond, status, link) values
    ('Postbank', 100, 'Girokonto eröffnen', 'ok', 'https://www.postbank.de/'), ('Einzelbank', 60, 'Konto eröffnen', 'ok', '')`);
  await fake.sql(`insert into public.bank_info (bank, ref_kind, ref_max, ref_period, claim_months, ref_note)
    values ('Postbank', 'nachtraeglich', 10, 'jahr', 3, 'Der Werber braucht deinen Namen und deine Kundennummer.')`);
  await syncNow(A.page);
  for (const bk of ["Postbank", "Einzelbank"]) {
    await openTab(A.page, "acc");
    await A.page.click('#p-acc [data-a="hnew"]');
    await A.page.fill('#sheet [data-f="bank"]', bk);
    await A.page.click('#sheet [data-a="hadd"]');
    await A.page.waitForSelector("#ov.hide", { state: "attached" });
  }
  await openBanks(A.page);
  ok((await A.page.textContent('#p-acc [data-a="bref"][data-v="Postbank"]')).includes("Als Werber eintragen"), "Bank ohne Links: „Als Werber eintragen“");
  await A.page.click('#p-acc [data-a="bref"][data-v="Postbank"]');
  ok(await A.page.locator('#sheet .ch.on.pre[data-v="nachtraeglich"] .pretag').count() === 1 && await A.page.locator('#sheet [data-f="bcode"]').count() === 0,
    "Vorgabe der Bank: Werbe-Art vorausgewählt und mit Funkeln markiert, kein Link-Feld");
  ok(await A.page.inputValue('#sheet [data-f="bmax"]') === "10" && await A.page.inputValue('#sheet [data-f="bper"]') === "jahr" && await A.page.locator("#sheet #bmaxrow.pre .pretag").count() === 1,
    "Limit der Bank vorausgefüllt, aber änderbar");
  ok(await A.page.locator('#sheet [data-a="brefkind"]').count() > 1, "Andere Werbe-Arten bleiben wählbar");
  await A.page.click('#sheet .ch[data-a="brefkind"][data-v="link"]');
  ok(await toastHas(A.page, "Laut den Bedingungen von Postbank") && /Laut den Bedingungen von Postbank ist es „Nachträglich melden“/.test(await sheetText(A.page)),
    "Andere Art als vorausgefüllt: Hinweis poppt auf und bleibt sichtbar");
  await A.page.click('#sheet #brefwarn [data-a="brefkind"]');
  ok(await A.page.locator("#sheet #brefwarn").count() === 0 && await A.page.locator('#sheet .ch.on[data-v="nachtraeglich"]').count() === 1, "Ein Tipp zurück zur Vorgabe der Bank");
  await A.page.click('#sheet .pretag >> nth=0');
  ok(await toastHas(A.page, "vorausgefüllt"), "Funkeln antippen erklärt die Vorausfüllung");
  {
    const st = await sheetText(A.page);
    ok(!st.includes("Der Werber braucht") && st.includes("stellst du den Antrag bei der Bank") && st.includes("innerhalb von 3 Monaten nach seiner Eröffnung"),
      "Werben-Seite spricht den Werber an, nicht die geworbene Person");
    const gap = await A.page.evaluate(() => { const i = document.querySelector('#sheet [data-f="bext"]'), n = i.nextElementSibling; return n.getBoundingClientRect().top - i.getBoundingClientRect().bottom; });
    ok(gap >= 6, `Hinweis unter dem Eingabefeld hat Abstand (${gap}px)`);
  }
  await A.page.fill('#sheet [data-f="bext"]', "2");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await waitRow("select 1 from public.bank_refs where bank = 'Postbank' and code = '' and ext_used = 2")).length === 1, "Ohne Link gespeichert, 2 außerhalb der App geworben");
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await openBanks(A.page);
  ok((await A.page.textContent('#p-acc [data-a="bref"][data-v="Postbank"]')).includes("noch 8 frei"), "Limit zählt Werbungen außerhalb der App mit");
  ok((await fake.sql("select 1 from public.bank_refs where bank = 'Postbank' and own_kind is null and own_max is null")).rows.length === 1, "Unverändert: Vorgabe der Bank gilt weiter");
  await A.page.click('#p-acc [data-a="bref"][data-v="Postbank"]');
  await A.page.fill('#sheet [data-f="bmax"]', "12");
  ok(await A.page.locator("#sheet #bmaxrow.pre, #sheet #bmaxrow .pretag").count() === 0, "Selbst geändert: Funkeln verschwindet");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await waitRow("select 1 from public.bank_refs where bank = 'Postbank' and own_max = 12")).length === 1, "Eigenes Limit gespeichert");
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  await openBanks(A.page);
  ok((await A.page.textContent('#p-acc [data-a="bref"][data-v="Postbank"]')).includes("noch 10 frei"), "Eigenes Limit gilt");
  await A.page.click('#p-acc [data-a="bref"][data-v="Einzelbank"]');
  await A.page.click('#sheet [data-a="brefkind"][data-v="einzelnc"]');
  ok((await sheetText(A.page)).includes("Neue Codes"), "Eigener Code je Person: Codes statt Links");
  ok(await A.page.locator('#sheet [data-a="bcadd"]').count() === 0, "Kein extra Knopf zum Hinzufügen");
  await A.page.fill('#sheet [data-f="badd"]', "https://example.com/einzel/1");
  await A.page.click('#sheet [data-a="brefsave"]');
  ok((await A.page.textContent("#sheet #err")).includes("Das sind Links"), "Links im Code-Register: Hinweis");
  await A.page.click('#sheet [data-a="brefkind"][data-v="einzeln"]');
  await A.page.fill('#sheet [data-f="badd"]', "https://example.com/einzel/1\nhttps://example.com/einzel/2");
  await A.page.click('#sheet [data-a="brefsave"]');
  await A.page.waitForSelector("#ov.hide", { state: "attached" });
  ok((await waitRow("select 1 from public.bank_ref_codes where bank = 'Einzelbank' having count(*) = 2")).length === 1, "„Speichern“ legt die eingetragenen Einzel-Links gleich mit an");
  ok(await toastHas(A.page, "2 Links für Einzelbank gespeichert"), "Meldung nennt die Anzahl");
  ok((await A.page.textContent('#p-acc [data-a="bref"][data-v="Einzelbank"]')).includes("noch 2 frei"), "Einzel-Links: freie Links werden angezeigt");

  await syncNow(B.page);
  async function startWith(bank) {
    await openTab(B.page, "todo");
    await B.page.click('#p-todo [data-a="offers"]');
    await B.page.locator('#sheet [data-a="offer"]', { hasText: bank }).click();
    await B.page.click('#sheet [data-a="choose"]');
    await B.page.waitForSelector('#sheet [data-a="pick"]:not([data-v=""])');
  }
  await startWith("Postbank");
  ok((await sheetText(B.page)).includes("meldet dich nach der Eröffnung") && (await sheetText(B.page)).includes("noch 10 Plätze frei"), "Werber-Auswahl zeigt Art und freie Plätze");
  await B.page.click('#sheet [data-a="pick"]:not([data-v=""])');
  await B.page.waitForSelector("#sheet .codebox");
  ok((await sheetText(B.page)).includes("Ohne Werbelink") && (await sheetText(B.page)).includes("Kundennummer") && await B.page.locator('#sheet a[href="https://www.postbank.de/"]').count() === 1,
    "Geworbener: kein Link, Hinweis der Bank und direkt zur Bank");
  await B.page.click('#sheet [data-a="close"]');
  await B.page.waitForSelector("#ov.hide", { state: "attached" });
  await swipe(B.page, "Postbank", 1);
  ok((await waitRow("select 1 from public.ref_uses u join public.offers o on o.id = u.offer_id where o.bank = 'Postbank' and u.opened_at is not null")).length === 1,
    "Konto eröffnet: der Werber wird benachrichtigt");

  await syncNow(A.page);
  await openTab(A.page, "acc");
  const acc = await A.page.textContent("#p-acc");
  ok(acc.includes("Zu melden") && acc.includes("Postbank") && acc.includes("melden bis"), "Werber sieht, wen er bis wann bei der Bank melden muss");
  await A.page.click('#p-acc [data-a="refmenu"]');
  ok((await sheetText(A.page)).includes("Formular abgeschickt"), "Antippen der Zeile öffnet „Formular abgeschickt“");
  await A.page.click('#sheet [data-a="refrep"]');
  ok((await waitRow("select 1 from public.ref_uses where reported_at is not null")).length === 1, "„Gemeldet“ abgehakt");
  await A.page.waitForFunction(() => !document.querySelector("#p-acc").textContent.includes("Zu melden"), null, { timeout: 8000 }).catch(() => {});
  ok(!(await A.page.textContent("#p-acc")).includes("Zu melden") && await A.page.isHidden("#ov"), "Nach dem Abhaken ist das Blatt zu und die Zeile weg");

  await startWith("Einzelbank");
  ok((await sheetText(B.page)).includes("Eigener Link wird dir zugeteilt"), "Einzel-Links: Hinweis in der Auswahl");
  await B.page.click('#sheet [data-a="pick"]:not([data-v=""])');
  await B.page.waitForFunction(() => document.querySelector("#sheet").textContent.includes("example.com/einzel/1"), null, { timeout: 8000 }).catch(() => {});
  ok((await sheetText(B.page)).includes("https://example.com/einzel/1"), "Ben bekommt genau einen Einzel-Link zugeteilt");
  ok((await waitRow("select 1 from public.bank_ref_codes where code = 'https://example.com/einzel/1' and given_to is not null")).length === 1, "Der Link ist im Register als vergeben vermerkt");
  await B.page.click('#sheet [data-a="close"]');
  await B.page.waitForSelector("#ov.hide", { state: "attached" });

  console.log("Wichtig beim Antrag");
  await openTab(B.page, "todo");
  await B.page.locator("#p-todo .it", { hasText: "Neue Bank" }).click();
  const st0 = await sheetText(B.page);
  ok(st0.includes("Aktionscode") && st0.includes("NEU2026"), "Beim Eröffnen steht der Aktionscode zum Kopieren da");
  ok(st0.includes("nur mit Video-Ident"), "Beim Eröffnen steht, wie man sich ausweisen muss");
  ok(st0.includes("Nicht mit Werben kombinierbar"), "Warnung, weil ein Werber gewählt ist");

  console.log("Bedingungs-Bausteine");
  await openTab(B.page, "todo");
  await swipe(B.page, "Neue Bank", 1);
  await B.page.waitForSelector('#sheet [data-a="brefsave"]');
  await B.page.click('#sheet [data-a="close"]');
  await B.page.waitForSelector("#ov.hide", { state: "attached" });
  ok(true, "Werbelink-Eingabe nach der Eröffnung lässt sich mit „Später“ schließen");
  const nb = () => B.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).items.find((a) => a.bank === "Neue Bank"));
  ok((await nb()).stage === 1 && (await nb()).parts.length === 3 && (await nb()).parts[2].w === true, "Aktion übernimmt die Bausteine, dazu die für den Werber");
  ok((await B.page.textContent('#p-todo .swr:has-text("Neue Bank")')).includes("0/2 Bedingungen"), "Liste zeigt erfüllte Bedingungen");
  await swipe(B.page, "Neue Bank", 1);
  ok((await nb()).stage === 1, "Weiterwischen gesperrt, solange Bausteine offen sind");
  await B.page.locator("#p-todo .it", { hasText: "Neue Bank" }).click();
  ok(await B.page.locator("#sheet .it.part").count() === 3 && (await sheetText(B.page)).includes("für deinen Werber"), "Jeder Baustein hat eine eigene Zeile, der für den Werber ist markiert");
  ok((await sheetText(B.page)).includes("sonst 4,90 € im Monat"), "Laufende Aktion zeigt die Kontoführung");
  const pstep = async (sel) => { await B.page.click(sel); await B.page.waitForTimeout(200); };
  await pstep('#sheet [data-a="pstep"][data-v$="|0|1"]');
  await pstep('#sheet [data-a="pstep"][data-v$="|0|1"]');
  await pstep('#sheet [data-a="pstep"][data-v$="|0|-1"]');
  ok(JSON.stringify((await nb()).pd) === "[1,0,0]", "Plus und Minus zählen je Baustein");
  await pstep('#sheet [data-a="pstep"][data-v$="|0|1"]');
  await pstep('#sheet [data-a="pstep"][data-v$="|1|1"]');
  ok(await toastHas(B.page, "Alle Bedingungen erfüllt"), "Alle Pflicht-Bausteine erfüllt (der für den Werber blockiert nicht)");
  await pstep('#sheet [data-a="pstep"][data-v$="|2|1"]');
  await pstep('#sheet [data-a="pstep"][data-v$="|2|1"]');
  await B.page.waitForFunction(() => !JSON.parse(localStorage.getItem("praemien-planer-v2"))._sync.dirty, null, { timeout: 10000 });
  await syncNow(B.page);
  ok(JSON.stringify((await nb()).pd) === "[2,1,2]", "Fortschritt bleibt nach dem Neuladen");
  await openTab(B.page, "todo");
  await swipe(B.page, "Neue Bank", 1);
  ok((await nb()).stage === 2, "Danach geht es weiter");
  ok((await waitRow("select 1 from public.ref_uses u join public.offers o on o.id = u.offer_id where o.bank = 'Neue Bank' and u.ref_ok_at = current_date")).length === 1, "Bedingungen samt Werber-Baustein erfüllt: Werber-Datum in der Datenbank");

  console.log("Hilfe-Chat");
  await openTab(B.page, "com");
  await B.page.click('#p-com [data-a="helplist"]');
  await B.page.locator('#sheet [data-a="ask"]', { hasText: "Testbank" }).click();
  ok((await sheetText(B.page)).includes("Wen möchtest du fragen?"), "Erst Aktion, dann auswählen, wen man fragt");
  await B.page.click('#sheet [data-a="askto"][data-v^="f|"]');
  await B.page.waitForSelector("#cmsg");
  ok((await sheetText(B.page)).includes("1 Freund hat die Aktion geschafft"), "Ben sieht, dass Anna die Aktion geschafft hat");
  ok(await B.page.locator("#sheet.full").count() === 1, "Hilfe-Chat nimmt das ganze Fenster ein");
  await B.page.fill("#cmsg", "Zeile 1\nZeile 2\nZeile 3\nZeile 4");
  const ta = await B.page.$eval("#cmsg", (t) => t.getBoundingClientRect().height);
  ok(ta > 70, "Eingabefeld wächst mit dem Text (" + Math.round(ta) + " px)");
  await B.page.fill("#cmsg", "<img src=x onerror=alert(1)> Zählt Lohn vom Nebenjob?");
  await B.page.click('#sheet [data-a="send"]');
  await B.page.waitForSelector("#sheet .msg.me");
  ok(await B.page.locator("#sheet .msg.me img").count() === 0, "Nachricht wird als Text angezeigt, nicht als HTML");
  await openTab(A.page, "com");
  await A.page.click('#p-com [data-a="helplist"]');
  await A.page.locator('#sheet [data-a="ask"]', { hasText: "Testbank" }).click();
  await A.page.click('#sheet [data-a="askto"][data-v^="f|"]');
  await A.page.waitForSelector('#sheet [data-a="like"]');
  ok((await sheetText(A.page)).includes("Zählt Lohn vom Nebenjob?"), "Anna sieht Bens Frage im Freundeskreis");
  await A.page.click('#sheet [data-a="like"]');
  ok(await toastHas(A.page, "Danke ist angekommen"), "Anna sagt Danke");
  await A.page.fill("#cmsg", "Bei mir hat jeder Geldeingang gezählt.");
  await A.page.click('#sheet [data-a="send"]');
  await A.page.waitForSelector("#sheet .msg.me");
  await A.page.click('#sheet [data-a="cscope"][data-v="p"]');
  await A.page.waitForSelector("#cmsg");
  ok(!(await sheetText(A.page)).includes("Nebenjob"), "Freundeskreis-Fragen sind nicht öffentlich");
  await closeSheet(A.page);

  console.log("Ranking");
  await syncNow(B.page);
  await openTab(B.page, "com");
  const rk = await B.page.textContent("#p-com");
  ok(!/ P\./.test(rk) && !rk.includes("Punkte im"), "Keine Punkte-Liste auf der Community-Seite");
  ok(rk.indexOf("Meine Freunde") < rk.indexOf("Chat") && rk.indexOf("Chat") < rk.indexOf("Hilfe"), "Reihenfolge: Absahner, Meine Freunde, Chat, Hilfe");
  ok(/noch niemand aus deinem Kreis/.test(rk) && !(await B.page.locator("#p-com .hero").count()), "Ohne Prämie im Vormonat kein Absahner");
  ok((await B.page.textContent('#p-com [data-a="friends"]')).includes("Freunde"), "Knopf „Freunde“ unter „Meine Freunde“");
  await fake.sql("update public.completions set completed_at = date_trunc('month', now()) - interval '10 days'");
  await syncNow(B.page);
  await openTab(B.page, "com");
  const hero = await B.page.locator("#p-com .hero").textContent();
  ok(/Absahner des Monats/.test(hero) && hero.includes("Anna Admin") && /\d+(\.\d+)? €/.test(hero), "Absahner ist Anna mit ihrer Prämie aus dem Vormonat (in €)");
  ok(await B.page.locator("#p-com .hero").evaluate((e) => e.getBoundingClientRect().top) < await B.page.locator("#p-com .sec").first().evaluate((e) => e.getBoundingClientRect().top), "Absahner steht ganz oben");
  await B.page.click('#p-com [data-a="help"]');
  ok((await sheetText(B.page)).includes("Häufige Fragen") && (await sheetText(B.page)).includes("So funktioniert Prämio"), "Hilfe zeigt Häufige Fragen und die Einführung");
  await B.page.click('#sheet [data-a="faq"]');
  await B.page.click('#sheet [data-a="help"]');
  ok((await sheetText(B.page)).includes("So funktioniert Prämio"), "Aus den Häufigen Fragen zurück zur Hilfe");
  await closeSheet(B.page);

  console.log("Anderes Thema");
  await openTab(B.page, "com");
  await B.page.click('#p-com [data-a="helplist"]');
  await B.page.waitForSelector('#sheet [data-a="ask"][data-v="sonst"]');
  ok((await B.page.locator('#sheet .grp').last().textContent()).includes("Zu einem anderen Thema fragen"), "Ganz unten: Zu einem anderen Thema fragen");
  await B.page.click('#sheet [data-a="ask"][data-v="sonst"]');
  await B.page.click('#sheet [data-a="askto"][data-v="f|sonst"]');
  await B.page.waitForSelector("#cmsg");
  await B.page.fill("#cmsg", "Wie lange dauert eine Kontoeröffnung meistens?");
  await B.page.click('#sheet [data-a="send"]');
  await B.page.waitForSelector("#sheet .msg.me");
  ok((await waitRow("select 1 from public.messages where offer_id is null and body like 'Wie lange%'")).length === 1, "Frage ohne Aktion gespeichert");
  await openTab(A.page, "com");
  await A.page.click('#p-com [data-a="helplist"]');
  await A.page.click('#sheet [data-a="ask"][data-v="sonst"]');
  await A.page.click('#sheet [data-a="askto"][data-v="f|sonst"]');
  await A.page.waitForSelector("#sheet .msg");
  ok((await sheetText(A.page)).includes("Wie lange dauert"), "Anna sieht Bens allgemeine Frage");
  await closeSheet(A.page); await closeSheet(B.page);

  console.log("Nachricht ans Team");
  await B.page.click('#p-com [data-a="helplist"]');
  await B.page.click('#sheet [data-a="ask"][data-v="sonst"]');
  await B.page.click('#sheet [data-a="askto"][data-v="t|sonst"]');
  await B.page.fill('#sheet [data-f="x"]', "Die App ist super, aber ein Dunkelmodus wäre toll.");
  await B.page.click('#sheet [data-a="docontact"]');
  await B.page.waitForFunction(() => document.getElementById("sheet").textContent.includes("Nachricht gesendet"));
  ok(true, "Ben schickt eine Nachricht");
  await openTab(A.page, "acc");
  await A.page.click('#p-acc [data-a="admin"]');
  await A.page.waitForSelector('#sheet [data-a="msgdone"]');
  ok((await sheetText(A.page)).includes("Dunkelmodus"), "Anna sieht die Nachricht im Admin-Bereich");
  await A.page.click('#sheet [data-a="msgdone"]');
  ok(await toastHas(A.page, "Erledigt"), "Nachricht erledigt");
  await closeSheet(A.page);

  console.log("Zinsen für alle");
  await syncNow(B.page);
  await openTab(B.page, "acc");
  await B.page.click('#p-acc [data-a="settings"]');
  await B.page.waitForSelector('#sheet [data-a="zinstoggle"]');
  ok(await B.page.locator('#sheet [data-a="export"], #sheet #import').count() === 0, "Kein Backup mehr zum Herunterladen oder Einspielen");
  await B.page.click('#sheet [data-a="zinstoggle"]');
  ok(await B.page.waitForFunction(() => /Wird gespeichert/.test(document.getElementById("synst").textContent), null, { timeout: 3000 }).then(() => true, () => false), "Nach einer Änderung: „Wird gespeichert …“ unter der E-Mail");
  ok(await B.page.waitForFunction(() => document.getElementById("synst").textContent === "Mit deinem Konto abgeglichen", null, { timeout: 8000 }).then(() => true, () => false), "Danach wechselt es bei offenem Blatt auf „Mit deinem Konto abgeglichen“");
  await B.page.click('#sheet [data-a="zinstoggle"]');

  console.log("Neues Passwort zweimal");
  await B.page.click('#sheet [data-a="newpw"]');
  await B.page.fill("#npw", "Neues-Passwort-1");
  await B.page.fill("#npw2", "Neues-Passwort-2");
  await B.page.click("#nbtn");
  ok((await B.page.textContent("#nerr")).includes("nicht gleich"), "Neues Passwort: Beide Eingaben müssen gleich sein");
  await closeSheet(B.page); await B.page.waitForSelector("#ov.hide", { state: "attached" });
  await B.page.click('#p-acc [data-a="settings"]');
  await B.page.waitForSelector('#sheet [data-a="zinstoggle"]');

  console.log("Namen nur einmal");
  await B.page.click('#sheet [data-a="profedit"]');
  await B.page.fill('#sheet [data-f="first"]', "anna");
  await B.page.fill('#sheet [data-f="last"]', "ADMIN");
  await B.page.click('#sheet [data-a="profsave"]');
  await B.page.waitForFunction(() => /gibt es bei Prämio schon/.test(document.getElementById("perr").textContent));
  ok((await B.page.textContent("#perr")).includes("zweiten Vornamen"), "Vergebener Name wird abgelehnt, mit Tipp zum zweiten Vornamen");
  ok((await waitRow("select 1 from public.profiles where first_name = 'Ben'")).length === 1, "Name bleibt unverändert");
  await B.page.click('#sheet [data-a="settings"]');
  await B.page.waitForSelector('#sheet [data-a="zinstoggle"]');

  console.log("Benachrichtigungen");
  /* Der Test-Browser verweigert Benachrichtigungen immer; hier tun wir so, als hätte Ben erlaubt */
  await B.page.evaluate(() => { Object.defineProperty(Notification, "permission", { get: () => "granted" }); Notification.requestPermission = async () => "granted"; });
  await B.page.click('#sheet [data-a="pushtoggle"]');
  ok(await toastHas(B.page, "noch nicht ganz eingerichtet"), "Ohne Server-Schlüssel: verständlicher Hinweis statt Fehler");
  await fake.sql("update public.push_config set public_key = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' where id = 1");
  /* Ohne echten Push-Dienst im Test: Anmelden beim Push-Dienst nachstellen */
  await B.page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready; let sub = null;
    Object.defineProperty(reg, "pushManager", { value: {
      getSubscription: async () => sub,
      subscribe: async () => (sub = { endpoint: "https://push.example/ben", toJSON: () => ({ endpoint: "https://push.example/ben", keys: { p256dh: "pk", auth: "au" } }), unsubscribe: async () => { sub = null; return true; } }),
    } });
  });
  await B.page.click('#sheet [data-a="pushtoggle"]');
  ok(await toastHas(B.page, "Benachrichtigungen sind an"), "Benachrichtigungen einschalten");
  ok((await waitRow("select 1 from public.push_subscriptions s join public.profiles p on p.id = s.user_id where p.first_name = 'Ben' and s.endpoint = 'https://push.example/ben'")).length === 1, "Gerät ist im Konto gespeichert");
  await B.page.waitForSelector("#pushsw.on");
  await B.page.click('#sheet [data-a="pushtoggle"]');
  ok(await toastHas(B.page, "Benachrichtigungen sind aus"), "Benachrichtigungen ausschalten");
  for (let i = 0; i < 30 && (await fake.sql("select 1 from public.push_subscriptions")).rows.length; i++) await new Promise((r) => setTimeout(r, 100));
  ok((await fake.sql("select 1 from public.push_subscriptions")).rows.length === 0, "Gerät ist wieder abgemeldet");

  await B.page.click('#sheet [data-a="zinstoggle"]');
  await closeSheet(B.page);

  /* Hinweis „Benachrichtigungen aktivieren“: einmal im Monat, höchstens dreimal */
  const pushAsk = () => B.page.evaluate(() => JSON.parse(localStorage.getItem("praemien-planer-v2")).pushAsk || null);
  ok(((await pushAsk()) || {}).n >= 1, "Wer Benachrichtigungen aus hat, bekam den Hinweis schon");
  const setAsk = (a) => B.page.evaluate((x) => { const s = JSON.parse(localStorage.getItem("praemien-planer-v2")); s.pushAsk = x; localStorage.setItem("praemien-planer-v2", JSON.stringify(s)); }, a);
  await setAsk({ n: 1, last: "2000-01-01" });
  await B.page.reload(); await B.page.waitForSelector("nav button");
  ok(await B.page.waitForFunction(() => /Benachrichtigungen aktivieren\?/.test(document.getElementById("sheet").textContent), null, { timeout: 12000 }).then(() => true, () => false),
    "Einen Monat später kommt der Hinweis wieder");
  ok(/blockiert/.test(await sheetText(B.page)), "Blockiert: Hinweis auf die Einstellungen des Handys");
  ok(((await pushAsk()) || {}).n === 2, "Zählt mit");
  await closeSheet(B.page);
  await setAsk({ n: 3, last: "2000-01-01" });
  await B.page.reload(); await B.page.waitForSelector("nav button"); await B.page.waitForTimeout(5000);
  ok(!/Benachrichtigungen aktivieren\?/.test(await sheetText(B.page)), "Nach dreimal kommt er nicht mehr");
  await openTab(B.page, "zins");
  ok((await B.page.textContent("#p-zins")).includes("Zinsbank"), "Ben sieht die vom Admin eingetragenen Zinsen");

  console.log("Direkter Angriff über die API");
  const hack = await B.page.evaluate(async (api) => {
    const a = JSON.parse(localStorage.getItem("praemio-auth"));
    const H = { apikey: "x", authorization: "Bearer " + a.access_token, "content-type": "application/json", prefer: "return=representation" };
    const r1 = await fetch(api + "/rest/v1/offers?bank=eq.Testbank", { method: "PATCH", headers: H, body: JSON.stringify({ amount: 99999 }) });
    const r2 = await fetch(api + "/rest/v1/profiles?first_name=eq.Ben", { method: "PATCH", headers: H, body: JSON.stringify({ is_admin: true }) });
    const r3 = await fetch(api + "/rest/v1/reports?select=*", { headers: H });
    return [r1.status === 200 ? (await r1.json()).length : -1, r2.status, r3.status === 200 ? (await r3.json()).length : -1];
  }, fake.url);
  ok(hack[0] <= 0, "Ben kann fremde Aktionen nicht ändern");
  ok(hack[1] >= 400, "Ben kann sich nicht selbst zum Admin machen");
  ok(hack[2] === 1, "Ben sieht nur seine eigene Nachricht ans Team");

  console.log("Konto löschen");
  await openTab(B.page, "acc");
  await B.page.click('#p-acc [data-a="settings"]');
  await B.page.click('#sheet [data-a="delacc"]');
  await B.page.waitForSelector("#sheet #dpw");
  ok(await B.page.locator('#sheet a[href^="mailto:"]', { hasText: "Prämio-Team" }).count() === 1 && (await B.page.getAttribute('#sheet a[href^="mailto:"]', "href")).includes("Konto%20l%C3%B6schen"), "Konto löschen: Fenster mit Passwort, darunter klein „Passwort vergessen? Schreib dem Prämio-Team“");
  await B.page.click('#sheet [data-a="dodelacc"]');
  ok((await B.page.textContent("#derr")).includes("Passwort"), "Ohne Passwort wird nichts gelöscht");
  await B.page.fill("#dpw", "Falsches-Passwort-1");
  await B.page.click('#sheet [data-a="dodelacc"]');
  await B.page.waitForFunction(() => document.getElementById("derr").textContent.includes("stimmt nicht"));
  ok(await B.page.locator("#ob:not(.hide)").count() === 0, "Mit falschem Passwort wird nichts gelöscht");
  await B.page.fill("#dpw", "Test-Passwort-123");
  await B.page.click('#sheet [data-a="dodelacc"]');
  await skipIntro(B.page);
  await B.page.waitForSelector("#ob:not(.hide) #aem", { timeout: 10000 });
  ok(true, "Ben ist gelöscht und abgemeldet");
  const left = await fake.sql("select (select count(*) from public.friendships) f, (select count(*) from public.messages m join public.profiles p on p.id = m.user_id where p.first_name = 'Ben') m, (select count(*) from public.offers where bank = 'Neue Bank' and created_by is null) o");
  ok(left.rows[0].f === 0 && left.rows[0].m === 0 && left.rows[0].o === 1, "Freundschaft und Beiträge weg, gemeldete Aktion bleibt ohne Namen");
  await syncNow(A.page);
  await openTab(A.page, "com");
  ok(!(await A.page.textContent("#p-com")).includes("Ben"), "Ben ist aus Annas Ranking verschwunden");

  console.log("Passwort");
  await openTab(A.page, "acc");
  await A.page.click('#p-acc [data-a="settings"]');
  await A.page.click('#sheet [data-a="newpw"]');
  await A.page.fill("#npw", "kurz");
  await A.page.click('#sheet [data-a="donewpw"]');
  ok((await A.page.textContent("#nerr")).includes("8 Zeichen"), "Zu kurzes Passwort wird abgelehnt");
  await A.page.fill("#npw", "Neues-Passwort-456");
  await A.page.fill("#npw2", "Neues-Passwort-456");
  await A.page.click('#sheet [data-a="donewpw"]');
  ok(await toastHas(A.page, "Neues Passwort gespeichert"), "Passwort geändert");

  const C1 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const c1 = await C1.newPage();
  c1.on("pageerror", (e) => errors.push("Gerät 3: " + String(e)));
  await c1.goto(URL0);
  await skipIntro(c1);
  await c1.waitForSelector("#ob:not(.hide) #aem");
  await c1.click('[data-a="authm"][data-v="in"]');
  await c1.click('[data-a="forgot"]');
  await c1.fill("#fem", "anna@test.de");
  await c1.click('#sheet [data-a="dofgt"]');
  await c1.waitForFunction(() => document.getElementById("sheet").textContent.includes("E-Mail ist unterwegs"));
  ok(fake.recovered.includes("anna@test.de"), "„Passwort vergessen“ fordert die Mail an");
  await c1.goto("about:blank");
  await c1.goto(URL0 + (await fake.recoveryHash("anna@test.de")));
  await c1.waitForSelector("#npw", { timeout: 10000 });
  ok(await c1.waitForSelector("#ob", { state: "detached", timeout: 3000 }).then(() => true, () => false), "Über den Mail-Link angemeldet, Einrichtung übersprungen");
  ok(!(await c1.evaluate(() => location.hash)).includes("access_token"), "Zugangsdaten verschwinden aus der Adresszeile");
  await c1.fill("#npw", "Wieder-Neu-789");
  await c1.fill("#npw2", "Wieder-Neu-789");
  await c1.click('#sheet [data-a="donewpw"]');
  ok(await toastHas(c1, "Neues Passwort gespeichert"), "Neues Passwort über den Mail-Link festgelegt");
  const login = await c1.evaluate(async (api) => (await fetch(api + "/auth/v1/token?grant_type=password", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "anna@test.de", password: "Wieder-Neu-789" }) })).status, fake.url);
  ok(login === 200, "Anmelden mit dem neuen Passwort klappt");
  await C1.close();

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
