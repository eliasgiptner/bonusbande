/* Kontoführung einer Aktion (0010_kontofuehrung.sql): wann ist das Konto kostenlos, was kostet es sonst?
   Felder in der App: fee (€/Monat sonst, 0 = immer kostenlos), freeIn (€ Geldeingang/Monat),
   freeAge (unter so vielen Jahren), freeEdu (Alter nur in Schule, Ausbildung, Studium), feeNote.
   "" heißt: steht nicht da bzw. noch nicht geprüft. */
import { eur, eur2 } from "./util.js";

export function feeKnown(o) {
  return !!o && (o.fee !== "" && o.fee !== null && o.fee !== undefined || !!o.freeIn || !!o.freeAge || !!o.feeNote);
}

/* Bedingungen fürs kostenlose Konto als Liste von Teilsätzen */
function ways(o) {
  const w = [];
  if (o.freeIn) w.push("ab " + eur(o.freeIn) + " Geldeingang im Monat");
  if (o.freeAge) w.push("unter " + o.freeAge + " Jahren" + (o.freeEdu ? " in Schule, Ausbildung oder Studium" : ""));
  return w;
}

/* Ein Satz für die Detailansicht */
export function feeText(o) {
  if (!feeKnown(o)) return "";
  const hasFee = o.fee !== "" && o.fee !== null && o.fee !== undefined;
  if (hasFee && Number(o.fee) === 0) return "Immer kostenlos.";
  const w = ways(o);
  const sonst = hasFee ? eur2(o.fee) + " im Monat" : "";
  if (w.length) return "Kostenlos " + w.join(" oder ") + (sonst ? ", sonst " + sonst : "") + ".";
  return sonst ? sonst + "." : "";
}

/* Kurz für Listen, z. B. "Kostenlos ab 700 € Eingang oder unter 28 · sonst 4,90 €" */
export function feeShort(o) {
  if (!feeKnown(o)) return "Kontoführung noch nicht geprüft";
  const hasFee = o.fee !== "" && o.fee !== null && o.fee !== undefined;
  if (hasFee && Number(o.fee) === 0) return "Konto immer kostenlos";
  const w = [];
  if (o.freeIn) w.push("ab " + eur(o.freeIn) + " Eingang");
  if (o.freeAge) w.push("unter " + o.freeAge + (o.freeEdu ? " in Ausbildung" : ""));
  const sonst = hasFee ? eur2(o.fee) + " im Monat" : "";
  if (w.length) return "Kostenlos " + w.join(" oder ") + (sonst ? " · sonst " + sonst.replace(" im Monat", "") : "");
  return sonst ? "Konto " + sonst + (o.feeNote ? " · Ausnahmen in der Aktion" : "") : "Kontoführung: siehe Aktion";
}

/* Passt die Altersregel auf dich? Nur ein Hinweis, die Bank prüft selbst. */
export function feeForAge(o, age) {
  if (!feeKnown(o) || !o.freeAge || age === null || age === undefined || age === "") return "";
  if (age >= o.freeAge) return "";
  return o.freeEdu
    ? "Für dich kostenlos, wenn du in Schule, Ausbildung oder Studium bist (du bist " + age + ")."
    : "Für dich kostenlos, solange du unter " + o.freeAge + " bist.";
}
