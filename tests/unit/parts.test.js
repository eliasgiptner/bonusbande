import { describe, it, expect } from "vitest";
import { sanitizeState } from "../../src/lib/sanitize.js";
import { normPart, normParts, partLabel, partWhen, partDue, partsState, partReminders, partsDueNow, pushReminders, MAX_PUSH_REM, MAX_PARTS } from "../../src/lib/parts.js";

describe("Bedingungs-Bausteine", () => {
  it("säubert Bausteine und verwirft Unbekanntes", () => {
    expect(normPart({ t: "geld", n: "2", min: "700", mon: true, folge: true, x: 1 })).toEqual({ t: "geld", n: 2, mon: true, min: 700, folge: true });
    expect(normPart({ t: "hack" })).toBe(null);
    expect(normPart({ t: "sonst" })).toBe(null);
    expect(normPart({ t: "login", n: 5 })).toEqual({ t: "login", n: 1 });
    expect(normPart({ t: "karte", n: 0 }).n).toBe(1);
    expect(normPart({ t: "karte", bis: "morgen" }).bis).toBeUndefined();
    expect(normParts(Array(20).fill({ t: "karte" })).length).toBe(MAX_PARTS);
    expect(normParts("x")).toEqual([]);
  });
  it("beschreibt Bausteine in Worten", () => {
    expect(partLabel({ t: "geld", n: 2, mon: true, folge: true, min: 700 })).toBe("Geldeingang ab 700 € in 2 Monaten in Folge, je Monat einmal");
    expect(partLabel({ t: "karte", n: 5 })).toBe("5 Kartenzahlungen");
    expect(partLabel(normPart({ t: "trans", n: 3, mon: true, je: 5, min: 25 }))).toBe("5 Transaktionen ab 25 € je Monat, 3 Monate");
    expect(normPart({ t: "trans", n: 3, je: 5 }).je).toBeUndefined();
    expect(partLabel({ t: "trans", n: 5, min: 25 })).toBe("5 Transaktionen ab 25 €");
    expect(partLabel({ t: "geld", n: 1, min: 500 })).toBe("Geldeingang ab 500 €");
    expect(partLabel({ t: "einw", n: 1 })).toBe("Einwilligung");
    expect(partLabel({ t: "guthaben", n: 1, min: 5000 })).toBe("Guthaben von mindestens 5.000 € halten");
    expect(partLabel({ t: "sonst", n: 1, txt: "Video-Ident abschließen" })).toBe("Video-Ident abschließen");
  });
  it("rechnet Fristen ab der Eröffnung, das frühere Datum gilt", () => {
    expect(partDue({ t: "geld", bis_m: 4 }, "2026-12-05")).toBe("2027-04-05");
    expect(partDue({ t: "geld", bis_m: 4, bis: "2027-03-31" }, "2026-12-05")).toBe("2027-03-31");
    expect(partDue({ t: "geld", bis_m: 4 }, "")).toBe("");
    expect(partWhen({ t: "geld", bis_m: 2 }, "")).toBe("innerhalb von 2 Monaten nach Eröffnung");
    expect(partWhen({ t: "geld", ab_m: 2, bis_m: 6 }, "2026-12-05")).toBe("ab 05.01.2027, bis 05.06.2027");
  });
  it("zählt nur Pflicht-Bausteine für das Weiterschieben", () => {
    const parts = [{ t: "geld", n: 2 }, { t: "login", n: 1 }, { t: "sparplan", n: 1, opt: true }];
    expect(partsState(parts, [0, 0, 0])).toEqual({ req: 2, full: 0, open: 2, frac: 0 });
    expect(partsState(parts, [2, 0, 0]).open).toBe(1);
    expect(partsState(parts, [5, 1, 0])).toEqual({ req: 2, full: 2, open: 0, frac: 1 });
    expect(partsState([{ t: "karte", n: 1, opt: true }], []).open).toBe(0);
  });
});

describe("Gespeicherter Stand", () => {
  it("behält Fristen, Werbe-Art und Bausteine beim Laden", () => {
    const st = sanitizeState({ profile: {}, items: [{
      id: "x1", bank: "ING", stage: 1, opened: "2026-12-05", cancelled: "nein", est: { frist: 1, hack: 1 },
      ref: "00000000-0000-0000-0000-000000000001", refKind: "nachtraeglich", refNote: "Name", refClaim: 3,
      parts: [{ t: "geld", n: 2 }, { t: "hack" }, { t: "login", n: 1 }], pd: [5, 1, "x"],
    }] });
    const a = st.items[0];
    expect(a.opened).toBe("2026-12-05");
    expect(a.cancelled).toBeUndefined();
    expect(a.est).toEqual({ frist: 1 });
    expect([a.refKind, a.refNote, a.refClaim]).toEqual(["nachtraeglich", "Name", 3]);
    expect(a.parts).toEqual([{ t: "geld", n: 2 }, { t: "login", n: 1 }]);
    expect(a.pd).toEqual([2, 1]);
  });
});

describe("Erinnerungen für Bedingungen", () => {
  const geld3 = { t: "geld", n: 3, mon: true, folge: true, min: 1500, bis_m: 4 };

  it("erinnert bei 'je Monat' in jedem offenen Monat am 20.", () => {
    const r = partReminders([geld3], [0], "2026-12-03", "2026-12-05", "2027-04-03");
    expect(r.map((x) => x.date)).toEqual(["2026-12-05", "2027-01-01", "2027-02-01"]);
    expect(r[0].label).toBe("Geldeingang ab 1.500 € (1 von 3)");
    expect(r[2].label).toBe("Geldeingang ab 1.500 € (3 von 3)");
  });

  it("zählt Geschafftes mit und lässt erledigte Bausteine weg", () => {
    const r = partReminders([geld3, { t: "login", n: 1 }], [2, 1], "2026-10-03", "2026-12-05");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ date: "2026-12-05", label: "Geldeingang ab 1.500 € (3 von 3)", i: 0 });
  });

  it("nimmt heute, wenn der Erste schon vorbei ist, und beginnt nicht vor ab_m", () => {
    expect(partReminders([geld3], [0], "2026-11-01", "2026-12-25")[0].date).toBe("2026-12-25");
    const r = partReminders([{ t: "geld", n: 1, mon: true, ab_m: 3 }], [0], "2026-12-03", "2026-12-05");
    expect(r[0].date).toBe("2027-02-03");
  });

  it("hört am letzten Tag des Bausteins auf", () => {
    const r = partReminders([{ t: "geld", n: 6, mon: true, bis_m: 2 }], [0], "2026-12-03", "2026-12-05");
    expect(r.map((x) => x.date)).toEqual(["2026-12-05", "2027-01-01", "2027-02-01"]);
  });

  it("erinnert sonst 2 Tage vor dem letzten Tag, ersatzweise vor der Frist der Aktion", () => {
    const r = partReminders([{ t: "karte", n: 5, bis_m: 2 }], [2], "2026-12-03", "2026-12-05");
    expect(r).toEqual([{ date: "2027-02-01", label: "5 Kartenzahlungen (noch 3), spätestens 03.02.2027", i: 0 }]);
    const f = partReminders([{ t: "login", n: 1, opt: true }], [0], "2026-12-03", "2026-12-05", "2027-03-01");
    expect(f[0].date).toBe("2027-02-27");
    expect(f[0].label).toMatch(/\(freiwillig\)$/);
    expect(partReminders([{ t: "login", n: 1 }], [0], "2026-12-03", "2026-12-05")).toEqual([]);
  });

  it("nach „+“ in diesem Monat erst im nächsten Monat, am Ersten", () => {
    const r = partReminders([geld3], [1], "2026-11-03", "2026-12-12", "", ["2026-12-10"]);
    expect(r.map((x) => x.date)).toEqual(["2027-01-01", "2027-02-01"]);
    expect(r[0].label).toBe("Geldeingang ab 1.500 € (2 von 3)");
  });

  it("nie später als 4 Tage vor Monatsende", () => {
    const r = partReminders([geld3], [1], "2026-11-03", "2026-12-30", "", ["2026-12-30"]);
    expect(r.map((x) => x.date)).toEqual(["2027-01-01", "2027-02-01"]);
  });

  it("„+“ aus einem früheren Monat: dieser Monat ist noch offen", () => {
    const r = partReminders([geld3], [1], "2026-11-03", "2026-12-05", "", ["2026-11-08"]);
    expect(r.map((x) => x.date)).toEqual(["2026-12-05", "2027-01-01"]);
    expect(partReminders([geld3], [1], "2026-11-03", "2026-12-12", "", ["2026-11-08"])[0].date).toBe("2026-12-12");
  });

  it("ignoriert kaputte Tage aus pdt", () => {
    expect(partReminders([geld3], [1], "2026-11-03", "2026-12-05", "", ["morgen"])[0].date).toBe("2026-12-05");
  });

  it("verkraftet fehlende Angaben", () => {
    expect(partReminders(null, null, "2026-12-03", "2026-12-05")).toEqual([]);
    expect(partReminders([geld3], undefined, "", "2026-12-05")).toEqual([]);
  });
});

describe("Push-Erinnerungen für Bedingungen", () => {
  const geld3 = { t: "geld", n: 3, mon: true, min: 1500, bis_m: 4 };
  const a = { id: "a1", bank: "DKB", stage: 1, parts: [geld3], pd: [1], opened: "2026-11-03", frist: "2027-03-03" };

  it("nimmt nur Aktionen im Schritt Bedingungen und gibt Tag, Bank, Text und Schlüssel", () => {
    const r = pushReminders([a, { ...a, id: "a2", stage: 2 }, { ...a, id: "a3", parts: [] }], "2026-12-05");
    expect(r).toEqual([
      { d: "2026-12-05", b: "DKB", t: "Geldeingang ab 1.500 € (2 von 3)", id: "a1:0:1" },
      { d: "2027-01-01", b: "DKB", t: "Geldeingang ab 1.500 € (3 von 3)", id: "a1:0:2" },
    ]);
  });

  it("sortiert nach Datum, begrenzt die Menge und verträgt Unsinn", () => {
    const many = Array.from({ length: 60 }, (_, k) => ({ ...a, id: "x" + k }));
    const r = pushReminders(many, "2026-12-05");
    expect(r).toHaveLength(MAX_PUSH_REM);
    expect(r.every((x, k) => !k || r[k - 1].d <= x.d)).toBe(true);
    expect(pushReminders(null, "2026-12-05")).toEqual([]);
    expect(pushReminders([null, { stage: 1 }], "2026-12-05")).toEqual([]);
  });
});

import { sanitizeState } from "../../src/lib/sanitize.js";
describe("Tag des letzten „+“ (pdt)", () => {
  const parts = [{ t: "geld", n: 3, mon: true }, { t: "login", n: 1 }];
  it("behält nur echte Tage, je Baustein", () => {
    const a = sanitizeState({ items: [{ id: "a", stage: 1, parts, pd: [1, 0], pdt: ["2026-12-10", "<img>", "2026-12-11"] }] }).items[0];
    expect(a.pdt).toEqual(["2026-12-10", ""]);
    const b = sanitizeState({ items: [{ id: "b", stage: 1, parts, pd: [0, 0], pdt: "x" }] }).items[0];
    expect(b.pdt).toBeUndefined();
  });
  it("geht in die Push-Erinnerungen ein", () => {
    const r = pushReminders([{ id: "a", bank: "DKB", stage: 1, parts: [parts[0]], pd: [1], pdt: ["2026-12-10"], opened: "2026-11-03" }], "2026-12-12");
    expect(r.map((x) => x.d)).toEqual(["2027-01-01", "2027-02-01"]);
  });
});

describe("Weitermachen: Bedingungen, die gerade anstehen", () => {
  const geld3 = { t: "geld", n: 3, mon: true, min: 1500 };
  it("monatliche Bedingung in diesem Monat erfüllt: steht nicht an", () => {
    expect(partsDueNow([geld3], [1], "2026-11-03", "2026-12-12", ["2026-12-02"])).toBe(false);
    expect(partsDueNow([geld3], [1], "2026-11-03", "2027-01-01", ["2026-12-02"])).toBe(true);
  });
  it("noch nicht erfüllt oder im letzten Monat erfüllt: steht an", () => {
    expect(partsDueNow([geld3], [0], "2026-11-03", "2026-12-12")).toBe(true);
    expect(partsDueNow([geld3], [1], "2026-11-03", "2026-12-12", ["2026-11-20"])).toBe(true);
  });
  it("erster Monat noch nicht dran: steht nicht an", () => {
    expect(partsDueNow([{ t: "geld", n: 1, mon: true, ab_m: 3 }], [0], "2026-12-03", "2026-12-05")).toBe(false);
  });
  it("andere offene Bedingung steht immer an, erledigte nie", () => {
    expect(partsDueNow([geld3, { t: "karte", n: 5 }], [1, 2], "2026-11-03", "2026-12-12", ["2026-12-02", ""])).toBe(true);
    expect(partsDueNow([geld3, { t: "karte", n: 5 }], [3, 5], "2026-11-03", "2026-12-12")).toBe(false);
  });
  it("ohne Bausteine: steht an", () => {
    expect(partsDueNow(null, null, "2026-11-03", "2026-12-12")).toBe(true);
    expect(partsDueNow([], [], "2026-11-03", "2026-12-12")).toBe(true);
  });
});
