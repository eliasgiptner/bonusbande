import { describe, it, expect } from "vitest";
import { checkEligibility } from "../../src/lib/eligibility.js";
import { normPart, partLabel } from "../../src/lib/parts.js";
import { sanitizeState } from "../../src/lib/sanitize.js";

const base = { bank: "Postbank", minAge: 18, maxAge: 0, lock: 12 };
const ctx = (history, items) => ({ profile: { birth: "1990-01-01", history }, items: items || [], today: "2026-12-05" });

describe("Wer darf mitmachen", () => {
  it("noch nie Kunde: jede frühere Kundschaft schließt aus, auch nach der Sperrfrist", () => {
    const r = checkEligibility({ ...base, lockNever: true }, ctx([{ bank: "Postbank", closed: "2020-01-01" }]));
    expect(r.ok).toBe(false);
    expect(r.r.join(" ")).toContain("noch nie Kunde");
    expect(checkEligibility({ ...base, lockNever: true }, ctx([])).ok).toBe(true);
  });
  it("nur ein früheres Girokonto zählt: Depot allein schadet nicht", () => {
    const h = [{ bank: "Postbank", closed: "", prod: ["depot"] }];
    expect(checkEligibility({ ...base, lockScope: "konto" }, ctx(h)).ok).toBe(true);
    expect(checkEligibility({ ...base, lockScope: "alle" }, ctx(h)).ok).toBe(false);
    /* ohne Angabe zur Regel lieber vorsichtig: zählt */
    expect(checkEligibility(base, ctx(h)).ok).toBe(false);
    /* ohne Produktangabe zählt es ebenfalls */
    expect(checkEligibility({ ...base, lockScope: "konto" }, ctx([{ bank: "Postbank", closed: "" }])).ok).toBe(false);
  });
  it("ausgeschlossene Schwesterbanken", () => {
    const o = { ...base, bank: "comdirect", lockBanks: "Commerzbank, Onvista" };
    expect(checkEligibility(o, ctx([{ bank: "Commerzbank", closed: "" }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([], [{ bank: "Onvista", stage: 1 }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "" }])).ok).toBe(true);
  });
});

describe("Bausteine: Summe, eigene Konten, jeden Monat", () => {
  it("beschreibt die neuen Angaben", () => {
    expect(partLabel(normPart({ t: "karte", sum: 500 }))).toBe("Kartenzahlungen von zusammen mindestens 500 €");
    expect(partLabel(normPart({ t: "karte", n: 3, mon: true, je: 5, sum: 200 }))).toBe("5 Kartenzahlungen je Monat, 3 Monate, je Monat zusammen mindestens 200 €");
    expect(partLabel(normPart({ t: "geld", n: 2, mon: true, min: 700, fremd: true }))).toBe("Geldeingang ab 700 € in 2 Monaten, je Monat einmal, nicht von eigenen Konten");
  });
  it("Haken-Bausteine zählen mit „je Monat“ jeden Monat", () => {
    expect(normPart({ t: "login", n: 3, mon: true }).n).toBe(3);
    expect(normPart({ t: "login", n: 3 }).n).toBe(1);
    expect(partLabel(normPart({ t: "login", n: 3, mon: true }))).toBe("Login in die App in 3 Monaten, je Monat einmal");
  });
});

describe("Deine Banken", () => {
  it("merkt sich die Produkte je Bank, nur bekannte", () => {
    const st = sanitizeState({ profile: { history: [{ bank: "DKB", closed: "", prod: ["giro", "hack", "depot", "giro"] }, { bank: "ING", closed: "" }] }, items: [] });
    expect(st.profile.history[0].prod).toEqual(["giro", "depot"]);
    expect(st.profile.history[1].prod).toBeUndefined();
  });
});
