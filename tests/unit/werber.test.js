import { describe, it, expect } from "vitest";
import { withRefParts, refMet, refDue } from "../../src/lib/werber.js";
import { partsState, normPart } from "../../src/lib/parts.js";

describe("Werber-Prämie", () => {
  const own = [{ t: "geld", n: 3, mon: true, min: 700 }];
  const extra = [{ t: "karte", n: 3 }];

  it("hängt nur die zusätzlichen Bausteine an und ersetzt alte", () => {
    const p = withRefParts(own, extra);
    expect(p).toHaveLength(2);
    expect(p[1]).toEqual({ t: "karte", n: 3, w: true });
    expect(withRefParts(p, [])).toEqual(own);
    expect(normPart({ t: "karte", n: 3, w: true }).w).toBe(true);
  });

  it("Werber-Bausteine blockieren die eigene Aktion nicht", () => {
    const p = withRefParts(own, extra);
    expect(partsState(p, [3, 0]).open).toBe(0);
  });

  it("erkennt, wann alles für den Werber erfüllt ist", () => {
    const o = { refWhen: "bedingungen" }, parts = withRefParts(own, extra);
    expect(refMet({ stage: 1, parts, pd: [3, 3] }, o)).toBe(false);
    expect(refMet({ stage: 2, parts, pd: [3, 2] }, o)).toBe(false);
    expect(refMet({ stage: 2, parts, pd: [3, 3] }, o)).toBe(true);
    expect(refMet({ stage: 1, parts: own, pd: [0] }, { refWhen: "eroeffnung" })).toBe(true);
    expect(refMet({ stage: 2, parts: own }, { refWhen: "praemie" })).toBe(false);
    expect(refMet({ stage: 3, parts: own }, {})).toBe(false);
  });

  it("rechnet den Tag aus, an dem die Werber-Prämie da sein sollte", () => {
    expect(refDue("2026-11-03", 30)).toBe("2026-12-04");
    expect(refDue("2026-11-03", 0)).toBe("2026-11-04");
    expect(refDue("2026-11-03", "")).toBe("");
    expect(refDue("", 30)).toBe("");
  });
});

import { sanitizeState } from "../../src/lib/sanitize.js";
describe("Werber-Prämien im Speicher", () => {
  it("behält gültige Einträge und verwirft Unsinn", () => {
    const s = sanitizeState({ wp: [
      { id: "r-x-y", bank: "DKB", name: "Cara", amount: "50", recv: "2026-12-05", sp: "nein" },
      { id: "<script>", bank: "DKB", amount: 5 }, { id: "w1", bank: "", amount: 5 }, "kaputt",
    ], items: [{ id: "a", refOk: "2026-12-01" }, { id: "b", refOk: "gestern" }] });
    expect(s.wp).toEqual([{ id: "r-x-y", bank: "DKB", name: "Cara", amount: 50, recv: "2026-12-05", sp: "nein" }]);
    expect(s.items[0].refOk).toBe("2026-12-01");
    expect(s.items[1].refOk).toBeUndefined();
  });
});

import { PRIVATE_KEYS, pickPrivate } from "../../src/lib/cloud.js";
describe("Selbst eingetragene Prämien", () => {
  it("behält gültige Einträge und verwirft Unsinn", () => {
    const s = sanitizeState({ pr: [
      { id: "p1", bank: "DKB", amount: "120", recv: "2026-03-01", sp: "ja", name: "weg" },
      { id: "<b>", bank: "DKB", amount: 5 }, { id: "p2", bank: " ", amount: 5 }, null,
    ] });
    expect(s.pr).toEqual([{ id: "p1", bank: "DKB", amount: 120, recv: "2026-03-01", sp: "ja" }]);
  });
  it("Werber-Prämien und eingetragene Prämien gehen mit ins Konto", () => {
    expect(PRIVATE_KEYS).toEqual(expect.arrayContaining(["wp", "pr"]));
    const d = pickPrivate({ profile: {}, items: [], wp: [{ id: "w1" }], pr: [{ id: "p1" }], _sync: {} });
    expect(d.wp).toEqual([{ id: "w1" }]);
    expect(d.pr).toEqual([{ id: "p1" }]);
    expect(d._sync).toBeUndefined();
  });
});

import { wpAskDate, WP_ASKS } from "../../src/lib/werber.js";
describe("Nachfragen zur Werber-Prämie", () => {
  const due = "2026-12-04";
  it("fragt zuerst am erwarteten Tag", () => {
    expect(wpAskDate(due, undefined)).toBe(due);
    expect(wpAskDate(due, { n: 0, last: "" })).toBe(due);
    expect(wpAskDate("", undefined)).toBe("");
  });
  it("nach „noch nicht“ drei Tage später, insgesamt höchstens dreimal", () => {
    expect(wpAskDate(due, { n: 1, last: "2026-12-04" })).toBe("2026-12-07");
    expect(wpAskDate(due, { n: 2, last: "2026-12-09" })).toBe("2026-12-12");
    expect(wpAskDate(due, { n: WP_ASKS, last: "2026-12-12" })).toBe("");
    expect(WP_ASKS).toBe(3);
  });
  it("fragt nie vor dem erwarteten Tag, auch wenn sich das Datum verschiebt", () => {
    expect(wpAskDate("2026-12-20", { n: 1, last: "2026-12-04" })).toBe("2026-12-20");
  });
  it("Antworten gehen mit ins Konto und werden geprüft", () => {
    expect(PRIVATE_KEYS).toContain("wpAsk");
    const s = sanitizeState({ wpAsk: { "r-a-b": { n: "9", last: "2026-12-04", x: 1 }, "<b>": { n: 1 }, "r-c": null } });
    expect(s.wpAsk).toEqual({ "r-a-b": { n: 3, last: "2026-12-04" } });
    expect(sanitizeState({ wpAsk: [1] }).wpAsk).toBeUndefined();
  });
});
