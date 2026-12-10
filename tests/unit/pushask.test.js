import { describe, it, expect } from "vitest";
import { pushAskDue, pushAskNext, PUSH_ASKS } from "../../src/lib/pushask.js";
import { sanitizeState } from "../../src/lib/sanitize.js";

describe("Hinweis „Benachrichtigungen aktivieren“", () => {
  it("kommt beim ersten Mal sofort", () => {
    expect(pushAskDue(undefined, "2026-12-10")).toBe(true);
    expect(pushAskDue({}, "2026-12-10")).toBe(true);
  });
  it("dann frühestens einen Monat später", () => {
    expect(pushAskDue({ n: 1, last: "2026-12-10" }, "2027-01-09")).toBe(false);
    expect(pushAskDue({ n: 1, last: "2026-12-10" }, "2027-01-10")).toBe(true);
  });
  it("hört nach drei Mal auf", () => {
    let a;
    ["2026-12-10", "2027-01-10", "2027-02-10"].forEach((d) => { expect(pushAskDue(a, d)).toBe(true); a = pushAskNext(a, d); });
    expect(a).toEqual({ n: PUSH_ASKS, last: "2027-02-10" });
    expect(pushAskDue(a, "2028-01-01")).toBe(false);
  });
  it("wird im gesicherten Stand gesäubert", () => {
    expect(sanitizeState({ pushAsk: { n: 2, last: "2026-12-10", x: "<img>" } }).pushAsk).toEqual({ n: 2, last: "2026-12-10" });
    expect(sanitizeState({ pushAsk: { n: 99, last: "morgen" } }).pushAsk).toEqual({ n: 3, last: "" });
    expect(sanitizeState({ pushAsk: "x" }).pushAsk).toBeUndefined();
  });
});
