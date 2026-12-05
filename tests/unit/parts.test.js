import { describe, it, expect } from "vitest";
import { sanitizeState } from "../../src/lib/sanitize.js";
import { normPart, normParts, partLabel, partWhen, partDue, partsState, MAX_PARTS } from "../../src/lib/parts.js";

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
