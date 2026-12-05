import { describe, it, expect } from "vitest";
import { spendeBetrag, paypalLink, SPENDE_IBAN } from "../../src/lib/spende.js";

describe("Prämio unterstützen", () => {
  it("rechnet 1 % der Prämie auf den Cent", () => {
    expect(spendeBetrag(300)).toBe(3);
    expect(spendeBetrag(125)).toBe(1.25);
    expect(spendeBetrag(50)).toBe(0.5);
    expect(spendeBetrag("100")).toBe(1);
    expect(spendeBetrag(0)).toBe(0);
    expect(spendeBetrag(-5)).toBe(0);
    expect(spendeBetrag("viel")).toBe(0);
  });
  it("baut den PayPal-Link mit Betrag", () => {
    expect(paypalLink(9)).toBe("https://www.paypal.me/EliasGiptner/9.00EUR");
    expect(paypalLink(3.75)).toBe("https://www.paypal.me/EliasGiptner/3.75EUR");
    expect(paypalLink(0)).toBe("https://www.paypal.me/EliasGiptner");
  });
  it("hat eine gültige IBAN", () => {
    const s = SPENDE_IBAN.replace(/ /g, ""), r = s.slice(4) + s.slice(0, 4);
    const n = r.split("").map((c) => parseInt(c, 36)).join("");
    expect(BigInt(n) % 97n).toBe(1n);
  });
});

import { offeneSpenden, spendeFaellig } from "../../src/lib/spende.js";
import { sanitizeState } from "../../src/lib/sanitize.js";

describe("Halbjährliche Erinnerung", () => {
  const it3 = (amount, sp, recv) => ({ stage: 3, amount, sp, recv });
  it("zählt nur Prämien ohne Spende", () => {
    const o = offeneSpenden([it3(300, "nein"), it3(200, "ja"), it3(150, "nein"), { stage: 2, amount: 500, sp: "nein" }, it3(100)]);
    expect([o.n, o.sum, o.betrag]).toEqual([2, 450, 4.5]);
  });
  it("fragt erst ab 400 € und 6 Monate nach der ersten Prämie ohne Spende", () => {
    const l = [it3(250, "nein", "2026-03-10"), it3(200, "nein", "2026-05-01")];
    expect(spendeFaellig(l, "", "2026-09-09")).toBe(null);
    expect(spendeFaellig(l, "", "2026-09-10").sum).toBe(450);
    expect(spendeFaellig(l.slice(0, 1), "", "2027-01-01")).toBe(null);
  });
  it("fragt nach einer Erinnerung erst wieder in 6 Monaten", () => {
    const l = [it3(500, "nein", "2025-01-01")];
    expect(spendeFaellig(l, "2026-12-05", "2027-06-04")).toBe(null);
    expect(spendeFaellig(l, "2026-12-05", "2027-06-05").n).toBe(1);
  });
  it("Merker überstehen das Speichern", () => {
    const s = sanitizeState({ spAsk: "2026-12-05", items: [{ id: "a", stage: 3, sp: "nein" }, { id: "b", sp: "hack" }] });
    expect(s.spAsk).toBe("2026-12-05");
    expect(s.items[0].sp).toBe("nein");
    expect(s.items[1].sp).toBeUndefined();
    expect(sanitizeState({ spAsk: "<b>" }).spAsk).toBeUndefined();
  });
});
