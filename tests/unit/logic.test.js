import { describe, it, expect } from "vitest";
import { iso, esc, color, imgSrc, addM, num, safe, dd, age } from "../../src/lib/util.js";
import { checkEligibility } from "../../src/lib/eligibility.js";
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
    expect(validState({ items: [], pool: [], profile: {} })).toBe(true);
    expect(validState({ items: [] })).toBe(false);
    expect(validState([])).toBe(false);
    expect(validState(null)).toBe(false);
  });
});
