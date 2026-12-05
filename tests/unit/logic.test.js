import { describe, it, expect } from "vitest";
import { iso, esc, color, imgSrc, addM, num, safe, dd, age, openBy } from "../../src/lib/util.js";
import { checkEligibility, schufaLevel } from "../../src/lib/eligibility.js";
import { zinsCalc } from "../../src/lib/zins.js";
import { validState } from "../../src/lib/storage.js";

const TODAY = "2026-12-02";
const offer = { bank: "DKB", minAge: 18, maxAge: 0, lock: 12 };

describe("Datum", () => {
  it("iso liefert lokales Datum mit führenden Nullen", () => {
    expect(iso(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
  it("addM kappt am Monatsende statt in den Folgemonat zu rutschen", () => {
    expect(iso(addM("2026-01-31", 1))).toBe("2026-02-28");
    expect(iso(addM("2024-01-31", 1))).toBe("2024-02-29");
    expect(iso(addM("2026-05-15", 12))).toBe("2027-05-15");
  });
  it("dd zählt Tage, auch über die Zeitumstellung", () => {
    expect(dd("2026-12-03", TODAY)).toBe(1);
    expect(dd("2026-11-30", TODAY)).toBe(-2);
    expect(dd("2027-03-29", "2027-03-27")).toBe(2);
  });
  it("age zählt den Geburtstag erst ab dem Tag selbst", () => {
    expect(age("2008-12-02", TODAY)).toBe(18);
    expect(age("2008-12-03", TODAY)).toBe(17);
    expect(age("", TODAY)).toBe(null);
  });
});

describe("Eingaben und Sicherheit", () => {
  it("num versteht Komma und ignoriert Unsinn", () => {
    expect(num("12,5")).toBe(12.5);
    expect(num("abc")).toBe(0);
    expect(num(null)).toBe(0);
  });
  it("esc maskiert HTML", () => {
    expect(esc('<img src=x onerror="a">')).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;");
  });
  it("safe lässt nur http(s)-Links durch", () => {
    expect(safe("https://dkb.de")).toBe("https://dkb.de");
    expect(safe("javascript:alert(1)")).toBe("");
    expect(safe('https://x.de" onmouseover="a')).toBe("");
  });
  it("color und imgSrc blocken Einschleusungen in style/src", () => {
    expect(color("#abc")).toBe("#abc");
    expect(color("red;background:url(x)")).toBe("#64748b");
    expect(imgSrc("data:image/jpeg;base64,AAAA")).toBe("data:image/jpeg;base64,AAAA");
    expect(imgSrc('x" onerror="alert(1)')).toBe("");
  });
});

describe("Berechtigung", () => {
  const P = { birth: "2000-01-01", history: [] };
  it("berechtigt, wenn nie Kunde und alt genug", () => {
    const c = checkEligibility(offer, { profile: P, items: [], today: TODAY });
    expect(c.ok).toBe(true);
    expect(c.warn).toBe(false);
  });
  it("warnt ohne Geburtsdatum, sperrt aber nicht", () => {
    const c = checkEligibility(offer, { profile: { history: [] }, items: [], today: TODAY });
    expect(c.ok).toBe(true);
    expect(c.warn).toBe(true);
  });
  it("zu jung oder zu alt", () => {
    expect(checkEligibility(offer, { profile: { birth: "2010-01-01" }, items: [], today: TODAY }).ok).toBe(false);
    const young = { ...offer, maxAge: 27 };
    expect(checkEligibility(young, { profile: { birth: "1990-01-01" }, items: [], today: TODAY }).ok).toBe(false);
  });
  it("Sperrfrist aus der Bank-Historie, Groß-/Kleinschreibung egal", () => {
    const p = { ...P, history: [{ bank: "dkb ", closed: "2026-05-15" }] };
    const c = checkEligibility(offer, { profile: p, items: [], today: TODAY });
    expect(c.ok).toBe(false);
    expect(c.r.join(" ")).toContain("15.05.2027");
  });
  it("Sperrfrist vorbei", () => {
    const p = { ...P, history: [{ bank: "DKB", closed: "2025-01-10" }] };
    expect(checkEligibility(offer, { profile: p, items: [], today: TODAY }).ok).toBe(true);
  });
  it("noch offenes Konto oder laufende Aktion sperrt", () => {
    expect(checkEligibility(offer, { profile: { ...P, history: [{ bank: "DKB", closed: "" }] }, items: [], today: TODAY }).ok).toBe(false);
    expect(checkEligibility(offer, { profile: P, items: [{ bank: "DKB", stage: 1 }], today: TODAY }).ok).toBe(false);
  });
  it("abgeschlossene Aktion: Sperre läuft ab Kündigung", () => {
    const items = [{ bank: "DKB", stage: 4, cancel: "2026-06-01" }];
    expect(checkEligibility(offer, { profile: P, items, today: TODAY }).ok).toBe(false);
    expect(checkEligibility(offer, { profile: P, items, today: "2027-06-01" }).ok).toBe(true);
  });
  it("erledigte Aktion ohne Kündigungsdatum: warst Kunde, nicht berechtigt", () => {
    const c = checkEligibility(offer, { profile: P, items: [{ bank: "DKB", stage: 4, cancel: "" }], today: TODAY });
    expect(c.ok).toBe(false);
    expect(c.r.join(" ")).toContain("schon Kunde");
  });
});

describe("Zinsen", () => {
  it("Neukundenzins für die Aktionsdauer, danach Grundzins", () => {
    const t = { r: 3, n: 6, r2: 1, max: 0 };
    expect(zinsCalc(t, 10000, 6)).toBe(150);
    expect(zinsCalc(t, 10000, 12)).toBe(200);
  });
  it("Höchstbetrag: darüber gibt es nur den Grundzins", () => {
    const t = { r: 3, n: 6, r2: 1, max: 5000 };
    expect(zinsCalc(t, 10000, 6)).toBe(100);
  });
  it("unbefristet und ohne Kapital", () => {
    expect(zinsCalc({ r: 2, n: 0, r2: 2, max: 0 }, 1200, 12)).toBe(24);
    expect(zinsCalc({ r: 2, n: 0, r2: 2, max: 0 }, -5, 12)).toBe(0);
  });
});

describe("Backup-Import", () => {
  it("erkennt gültige und ungültige Dateien", () => {
    expect(validState({ items: [], profile: {} })).toBe(true);
    expect(validState({ items: [] })).toBe(false);
    expect(validState([])).toBe(false);
    expect(validState(null)).toBe(false);
  });
});

import { sanitizeState } from "../../src/lib/sanitize.js";
describe("sanitizeState: manipulierte Stände werden entschärft", () => {
  const evil = '"><img src=x onerror=alert(1)>';
  const s = sanitizeState({
    seedV: 8,
    profile: { first: "Anna", last: "B", birth: evil, photo: "javascript:alert(1)", tax: evil, cap: evil, capVis: evil, zmon: 7, history: [{ bank: "DKB", closed: evil }, null, "x"] },
    items: [{ id: evil, poolId: evil, bank: "X", amount: evil, stage: evil, sn: evil, sd: 3, color: "red;background:url(x)", open: evil, ref: "r1", refName: "Lena" },
      { id: "x1", stage: 9 }, { id: "x1", stage: -1 }],
    pool: [{ id: "p1" }], users: [{ name: "Fake" }], refs: [], chats: {},
    known: { [evil]: true, "123e4567-e89b-12d3-a456-426614174000": true },
  });
  it("wirft Prototyp-Beispieldaten raus", () => {
    expect(s.pool).toBeUndefined(); expect(s.users).toBeUndefined(); expect(s.refs).toBeUndefined(); expect(s.chats).toBeUndefined();
  });
  it("lässt nur sichere IDs, Zahlen, Daten und Farben durch", () => {
    const a = s.items[0];
    expect(a.id).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.poolId).toBe(""); expect(a.ref).toBe(""); expect(a.refName).toBe("");
    expect(a.amount).toBe(0); expect(a.stage).toBe(0); expect(a.sn).toBe(0);
    expect(a.color).toBe("#64748b"); expect(a.open).toBe("");
    expect(s.items[1].stage).toBe(4); expect(s.items[2].stage).toBe(0);
    expect(new Set(s.items.map((i) => i.id)).size).toBe(3);
  });
  it("Profil: Datum, Bild, Auswahlfelder", () => {
    expect(s.profile.birth).toBe(""); expect(s.profile.photo).toBe(""); expect(s.profile.tax).toBe("");
    expect(s.profile.cap).toBe(0); expect(s.profile.capVis).toBe("me"); expect(s.profile.zmon).toBe(6);
    expect(s.profile.history).toEqual([{ bank: "DKB", closed: "" }]);
    expect(Object.keys(s.known)).toEqual(["123e4567-e89b-12d3-a456-426614174000"]);
    expect(s.profile.name).toBe("Anna B");
  });
  it("behält gültige Daten unverändert", () => {
    const ok = sanitizeState({ profile: { first: "A", last: "B", birth: "2000-01-31", tax: "no", cap: 5000, capVis: "friends", zmon: 12 },
      items: [{ id: "x5", poolId: "123e4567-e89b-12d3-a456-426614174000", bank: "DKB", amount: 150, stage: 2, sn: 3, sd: 3, su: "Eingänge", payout: "2026-05-01", color: "#2f7de1" }] });
    expect(ok.items[0]).toMatchObject({ id: "x5", bank: "DKB", amount: 150, stage: 2, sn: 3, sd: 3, payout: "2026-05-01", color: "#2f7de1" });
    expect(ok.profile).toMatchObject({ birth: "2000-01-31", tax: "no", cap: 5000, capVis: "friends", liq: 5000, zmon: 12 });
  });
});

describe("Schufa-Stufe", () => {
  it("Kreditkarte, Dispo oder Schufa-Haken = 2", () => {
    expect(schufaLevel({ cond: "Kreditkarte beantragen" })).toBe(2);
    expect(schufaLevel({ cond: "Girokonto mit Dispo" })).toBe(2);
    expect(schufaLevel({ cond: "x", schufa: true })).toBe(2);
  });
  it("normales Girokonto = 1", () => {
    expect(schufaLevel({ cond: "Erstes Girokonto eröffnen" })).toBe(1);
    expect(schufaLevel({ cond: "AktivKonto online eröffnen" })).toBe(1);
  });
  it("ohne Hinweis auf Konto oder Kredit = 0", () => {
    expect(schufaLevel({ cond: "3 Monate Geldeingang ab 700 €" })).toBe(0);
  });
});

import { bankName, bankKey, bankSearch, bankKnown, BANK_COUNT } from "../../src/lib/banks.js";
import { same } from "../../src/lib/util.js";
import { checkEligibility as ce } from "../../src/lib/eligibility.js";

describe("Bankverzeichnis", () => {
  it("enthält überregionale und regionale Banken", () => {
    expect(BANK_COUNT).toBeGreaterThan(1000);
    for (const b of ["Hamburger Sparkasse", "Berliner Volksbank", "Sparda-Bank West", "PSD Bank Nord", "Trade Republic", "Revolut", "American Express"])
      expect(bankKnown(b)).toBe(b);
  });
  it("erkennt andere Schreibweisen", () => {
    for (const [a, b] of [["Post Bank", "Postbank"], ["Postbank AG", "Postbank"], ["ing-diba", "ING"], ["Deutsche Kreditbank", "DKB"],
      ["Comdirekt", "comdirect"], ["haspa", "Hamburger Sparkasse"], ["Number26", "N26"], ["amex", "American Express"], ["Sparda Bank Berlin", "Sparda-Bank Berlin"]])
      expect(bankName(a)).toBe(b);
  });
  it("lässt Unbekanntes stehen, nur ohne doppelte Leerzeichen", () => {
    expect(bankName("  Meine  Hausbank ")).toBe("Meine Hausbank");
  });
  it("vergleicht über den Schlüssel", () => {
    expect(same("Post Bank", "Postbank AG")).toBe(true);
    expect(same("DKB", "Deutsche Kreditbank")).toBe(true);
    expect(same("Deutsche Bank", "DKB")).toBe(false);
    expect(same("Sparkasse KölnBonn", "Kreissparkasse Köln")).toBe(false);
    expect(bankKey("ING")).toBe(bankKey("ING-DiBa AG"));
  });
  it("schlägt beim Tippen vor", () => {
    expect(bankSearch("spark köln").map((x) => x.n)).toContain("Sparkasse KölnBonn");
    expect(bankSearch("Comdi")[0].n).toBe("comdirect");
    expect(bankSearch("x")).toEqual([]);
  });
  it("hilft bei Tippfehlern", () => {
    const r = bankSearch("Trade Repbulic");
    expect(r[0]).toEqual({ n: "Trade Republic", fuzzy: true });
    expect(bankSearch("Posbank")[0].n).toBe("Postbank");
  });
  it("Neukunden-Prüfung erkennt die Bank trotz anderer Schreibweise", () => {
    const o = { bank: "Postbank", lock: 6, minAge: 18 };
    const r = ce(o, { profile: { birth: "1990-01-01", history: [{ bank: "Post Bank AG", closed: "" }] }, items: [], today: "2026-12-03" });
    expect(r.ok).toBe(false);
    expect(r.r.join(" ")).toContain("Du hast noch ein Konto bei Postbank");
  });
});

describe("Frist zum Eröffnen", () => {
  it("zwei Tage vor Ende der Aktion", () => { expect(openBy("2027-01-31", "2026-12-04")).toBe("2027-01-29"); });
  it("über den Monatswechsel", () => { expect(openBy("2027-03-01", "2026-12-04")).toBe("2027-02-27"); });
  it("nie vor heute", () => { expect(openBy("2026-12-05", "2026-12-04")).toBe("2026-12-04"); });
  it("ohne Ende oder abgelaufen: leer", () => { expect(openBy("", "2026-12-04")).toBe(""); expect(openBy("2026-12-01", "2026-12-04")).toBe(""); });
});

import { condDue, payoutDue, cancelFrom } from "../../src/lib/util.js";
describe("Fristen nach jedem Schritt", () => {
  const T = "2026-12-04";
  it("Bedingungen: Monate ab Eröffnung minus 2 Tage", () => { expect(condDue({ condM: 4 }, "2026-12-04", T)).toEqual({ d: "2027-04-02", est: false }); });
  it("Bedingungen: fester Tag minus 2 Tage", () => { expect(condDue({ condUntil: "2027-01-15" }, "2026-12-04", T)).toEqual({ d: "2027-01-13", est: false }); });
  it("Bedingungen unbekannt: 3 Monate, geschätzt", () => { expect(condDue({}, "2026-12-04", T)).toEqual({ d: "2027-03-02", est: true }); });
  it("Prämie: fester Tag", () => { expect(payoutDue({ payDate: "2027-01-31" }, "2026-12-04", T)).toEqual({ d: "2027-01-31", est: false }); });
  it("Prämie: Monate ab Eröffnung", () => { expect(payoutDue({ payM: 4 }, "2026-11-10", T)).toEqual({ d: "2027-03-10", est: false }); });
  it("Prämie unbekannt: 2 Monate ab heute, geschätzt", () => { expect(payoutDue(null, "2026-10-01", T)).toEqual({ d: "2027-02-04", est: true }); });
  it("Kündigen: Mindestlaufzeit ab Eröffnung", () => { expect(cancelFrom({ keepM: 12 }, "2026-12-04", T)).toEqual({ d: "2027-12-04", est: false }); });
  it("Kündigen: nur bis zur Prämie = sofort", () => { expect(cancelFrom({ keepM: 0 }, "2026-08-01", T)).toEqual({ d: T, est: false }); });
  it("Kündigen unbekannt: 6 Monate ab Eröffnung, geschätzt", () => { expect(cancelFrom({}, "2026-12-04", T)).toEqual({ d: "2027-06-04", est: true }); });
  it("Nie in der Vergangenheit", () => { expect(condDue({ condUntil: "2026-12-01" }, "2026-11-01", T).d).toBe(T); });
});

const validStateItem = (it) => sanitizeState({ profile: {}, items: [it] }).items[0];
describe("Gespeicherter Stand: neuere Felder", () => {
  it("behält Eröffnungs-/Kündigungsdatum, Schätzungen und Werbe-Art beim Laden", () => {
    const a = validStateItem({
      id: "x1", bank: "ING", stage: 1, opened: "2026-12-05", cancelled: "nein", est: { frist: 1, hack: 1 },
      ref: "00000000-0000-0000-0000-000000000001", refKind: "nachtraeglich", refNote: "Name", refClaim: 3,
    });
    expect(a.opened).toBe("2026-12-05");
    expect(a.cancelled).toBeUndefined();
    expect(a.est).toEqual({ frist: 1 });
    expect([a.refKind, a.refNote, a.refClaim]).toEqual(["nachtraeglich", "Name", 3]);
  });
});
