import { describe, it, expect } from "vitest";
import { feeText, feeShort, feeForAge, feeKnown } from "../../src/lib/fee.js";

const dkb = { fee: 4.5, freeIn: 700, freeAge: 28, freeEdu: false, feeNote: "" };
const cd = { fee: 4.9, freeIn: 700, freeAge: 28, freeEdu: true, feeNote: "Oder 3 Zahlungen mit Apple Pay." };
const cb = { fee: 4.9, freeIn: "", freeAge: "", freeEdu: false, feeNote: "Kostenlos ab 50.000 € Vermögen." };
const leer = { fee: "", freeIn: "", freeAge: "", freeEdu: false, feeNote: "" };

describe("Kontoführung", () => {
  it("beschreibt, wann das Konto kostenlos ist", () => {
    expect(feeText(dkb)).toBe("Kostenlos ab 700 € Geldeingang im Monat oder unter 28 Jahren, sonst 4,50 € im Monat.");
    expect(feeText(cd)).toBe("Kostenlos ab 700 € Geldeingang im Monat oder unter 28 Jahren in Schule, Ausbildung oder Studium, sonst 4,90 € im Monat.");
    expect(feeText(cb)).toBe("4,90 € im Monat.");
    expect(feeText({ ...leer, fee: 0 })).toBe("Immer kostenlos.");
    expect(feeText({ ...leer, freeIn: 1000 })).toBe("Kostenlos ab 1.000 € Geldeingang im Monat.");
  });
  it("zeigt in Listen eine kurze Zeile", () => {
    expect(feeShort(dkb)).toBe("Kostenlos ab 700 € Eingang oder unter 28 · sonst 4,50 €");
    expect(feeShort(cb)).toBe("Konto 4,90 € im Monat · Ausnahmen in der Aktion");
    expect(feeShort(leer)).toBe("Kontoführung noch nicht geprüft");
    expect(feeShort({ ...leer, fee: 0 })).toBe("Konto immer kostenlos");
  });
  it("leer heißt: noch nicht geprüft", () => {
    expect(feeKnown(leer)).toBe(false);
    expect(feeKnown({ ...leer, fee: 0 })).toBe(true);
    expect(feeText(leer)).toBe("");
  });
  it("sagt dir, ob die Altersregel auf dich passt", () => {
    expect(feeForAge(dkb, 25)).toBe("Für dich kostenlos, solange du unter 28 bist.");
    expect(feeForAge(dkb, 28)).toBe("");
    expect(feeForAge(dkb, null)).toBe("");
    expect(feeForAge(cd, 22)).toContain("Schule, Ausbildung oder Studium");
    expect(feeForAge(cb, 20)).toBe("");
  });
});
