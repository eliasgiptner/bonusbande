import { describe, it, expect } from "vitest";
import { checkEligibility } from "../../src/lib/eligibility.js";
import { normPart, partLabel } from "../../src/lib/parts.js";
import { sanitizeState } from "../../src/lib/sanitize.js";
import { bankGroup, siblings } from "../../src/lib/banks.js";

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
  it("nur eine frühere Kreditkarte zählt: Girokonto allein schadet nicht", () => {
    const o = { ...base, bank: "DKB", lockScope: "karte" };
    const giro = checkEligibility(o, ctx([{ bank: "DKB", closed: "", prod: ["giro"] }]));
    expect(giro.ok).toBe(true);
    expect(giro.r.join(" ")).toContain("nur eine frühere Kreditkarte");
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "", prod: ["giro", "karte"] }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "2026-06-01", prod: ["karte"] }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "2025-06-01", prod: ["karte"] }])).ok).toBe(true);
    /* ohne Produktangabe lieber vorsichtig: zählt */
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "" }])).ok).toBe(false);
  });
  it("ausgeschlossene Schwesterbanken", () => {
    const o = { ...base, bank: "comdirect", lockBanks: "Commerzbank, Onvista" };
    expect(checkEligibility(o, ctx([{ bank: "Commerzbank", closed: "" }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([], [{ bank: "Onvista", stage: 1 }])).ok).toBe(false);
    expect(checkEligibility(o, ctx([{ bank: "DKB", closed: "" }])).ok).toBe(true);
  });
});

describe("Bankgruppen", () => {
  it("kennt belegte Gruppen, auch bei anderer Schreibweise", () => {
    expect(bankGroup("Comdirect Bank").name).toBe("Commerzbank");
    expect(siblings("Post Bank")).toEqual(["Deutsche Bank", "norisbank", "maxblue"]);
    expect(siblings("Consors")).toEqual(["DAB BNP Paribas"]);
    expect(bankGroup("DAB").name).toBe("BNP Paribas");
    expect(siblings("onvista")).toEqual(["Commerzbank", "comdirect"]);
    expect(siblings("DKB")).toEqual([]);
  });
  const o = { ...base, bank: "comdirect" };
  const h = ctx([{ bank: "Commerzbank AG", closed: "" }]);
  it("Gruppe ausgeschlossen: Konto bei der Schwesterbank sperrt", () => {
    const r = checkEligibility({ ...o, lockGroup: true }, h);
    expect(r.ok).toBe(false);
    expect(r.r.join(" ")).toContain("noch ein Konto bei Commerzbank AG");
  });
  it("Gruppe ausdrücklich erlaubt: kein Hinweis", () => {
    const r = checkEligibility({ ...o, lockGroup: false }, h);
    expect(r.ok).toBe(true);
    expect(r.grp).toBe(false);
  });
  it("steht nicht da: berechtigt, aber „Bitte prüfen“ mit Hinweis auf die Gruppe", () => {
    const r = checkEligibility(o, h);
    expect(r.ok).toBe(true);
    expect(r.warn).toBe(true);
    expect(r.grp).toBe(true);
    expect(r.r.join(" ")).toContain("Commerzbank-Gruppe");
    /* nur ein Hinweis je Bank, auch wenn Aktion und Bankliste beide passen */
    const r2 = checkEligibility(o, ctx([{ bank: "Commerzbank", closed: "" }], [{ bank: "Commerzbank", stage: 1 }]));
    expect(r2.r.filter((x) => /Gruppe/.test(x)).length).toBe(1);
    /* abgelaufene Sperrfrist bei der Schwesterbank: kein Hinweis */
    expect(checkEligibility(o, ctx([{ bank: "Commerzbank", closed: "2020-01-01" }])).grp).toBe(false);
  });
  it("eigene Bank sperrt weiter wie bisher", () => {
    expect(checkEligibility(o, ctx([{ bank: "comdirect", closed: "" }])).ok).toBe(false);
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
