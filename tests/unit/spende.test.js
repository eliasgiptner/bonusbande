import { describe, it, expect } from "vitest";
import { spendeBetrag, paypalLink, SPENDE_IBAN } from "../../src/lib/spende.js";

describe("Prämio unterstützen", () => {
  it("rechnet 3 % der Prämie auf den Cent", () => {
    expect(spendeBetrag(300)).toBe(9);
    expect(spendeBetrag(125)).toBe(3.75);
    expect(spendeBetrag(50)).toBe(1.5);
    expect(spendeBetrag("100")).toBe(3);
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
