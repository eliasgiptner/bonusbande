import { describe, it, expect } from "vitest";
import { pauseLead, pauseDate, openReferrals } from "../../src/lib/werber.js";

describe("Werben pausieren", () => {
  it("rechnet die Vorlaufzeit aus Bedingungen und Auszahlung", () => {
    expect(pauseLead([{ condM: 3, refDays: 28 }])).toBe(14 + 90 + 28);
    expect(pauseLead([{ refWhen: "eroeffnung", refDays: 56 }])).toBe(14 + 56);
    expect(pauseLead([])).toBe(14 + 90 + 56);
    expect(pauseLead([{ condM: 1, refDays: 10 }, { condM: 4, refDays: "" }])).toBe(14 + 120 + 56);
  });
  it("pausiert vor „Kündigen ab“", () => {
    expect(pauseDate([{ stage: 3, cancel: "2027-06-30" }], 30)).toBe("2027-05-31");
    expect(pauseDate([{ stage: 1, cancel: "2027-06-30" }, { stage: 2, cancel: "2027-08-01" }], 1)).toBe("2027-07-31");
  });
  it("pausiert nicht, wenn ich das Konto behalte oder kein Datum kenne", () => {
    expect(pauseDate([{ stage: 3, cancel: "2027-06-30", keep: true }], 30)).toBe("");
    expect(pauseDate([{ stage: 2, cancel: "" }], 30)).toBe("");
    expect(pauseDate([{ stage: 0, cancel: "2027-06-30" }], 30)).toBe("");
    expect(pauseDate([], 30)).toBe("");
  });
  it("pausiert ab der Kündigung, wenn alles gekündigt ist", () => {
    expect(pauseDate([{ stage: 4, cancel: "2027-06-30", cancelled: "2027-07-02" }], 30)).toBe("2027-07-02");
  });
  it("findet Werbungen mit ausstehender Werber-Prämie", () => {
    const key = (b) => String(b).toLowerCase();
    const refs = [
      { bank: "Testbank", user: "a", offer: "o", opened: "2026-11-01" },
      { bank: "testbank", user: "b", offer: "o", opened: "2026-10-01" },
      { bank: "Testbank", user: "c", offer: "o", opened: "2025-01-01" },
      { bank: "Andere", user: "d", offer: "o", opened: "2026-11-01" },
    ];
    const r = openReferrals(refs, key, "TESTBANK", (x) => x.user === "b", "2026-12-05");
    expect(r.map((x) => x.user)).toEqual(["a"]);
  });
});
