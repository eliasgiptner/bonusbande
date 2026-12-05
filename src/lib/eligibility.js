/* Berechtigungs-Check: Darf diese Person bei dieser Prämienaktion mitmachen? */
import { age, addM, iso, fmt, same } from "./util.js";

export function ageTxt(o) {
  return o.minAge && o.maxAge ? o.minAge + " bis " + o.maxAge + " Jahre"
    : o.minAge ? "ab " + o.minAge + " Jahren"
    : o.maxAge ? "bis " + o.maxAge + " Jahre" : "keine Vorgabe";
}

/**
 * @param o       Aktion aus dem Pool ({bank, minAge, maxAge, lock, lockNever, lockScope, lockBanks})
 *                lockNever: nur wer noch nie Kunde war; lockScope "konto": nur ein früheres Girokonto zählt,
 *                "alle": jedes Produkt; lockBanks: weitere ausgeschlossene Banken (Komma-Liste)
 * @param ctx     {profile:{birth, history:[{bank, closed, prod:["giro","depot","tagesgeld","karte"]}]}, items:[{bank, stage, cancel}], today:"JJJJ-MM-TT"}
 * @returns       {ok, warn, r:[Gründe]}
 */
export function checkEligibility(o, ctx) {
  const r = [], P = ctx.profile || {}, today = ctx.today, a = age(P.birth, today), lock = Number(o.lock) || 0;
  let ok = true, warn = false;
  if (a === null) { warn = true; r.push("Trag im Konto dein Geburtsdatum ein, damit das Alter geprüft werden kann."); }
  else {
    if (o.minAge && a < o.minAge) { ok = false; r.push("Mindestalter " + o.minAge + " Jahre, du bist " + a + "."); }
    if (o.maxAge && a > o.maxAge) { ok = false; r.push("Nur bis " + o.maxAge + " Jahre, du bist " + a + "."); }
  }
  const banks = [o.bank].concat(String(o.lockBanks || "").split(",").map((b) => b.trim()).filter(Boolean));
  const hit = (b) => banks.some((x) => same(x, b));
  const nm = (b) => (same(b, o.bank) ? o.bank : b);
  const at = (b) => (same(b, o.bank) ? "hier" : "bei " + b);
  (ctx.items || []).forEach((i) => {
    if (!hit(i.bank)) return;
    if (i.stage < 4) { ok = false; r.push("Bei " + nm(i.bank) + " läuft schon eine Aktion von dir."); }
    else if (o.lockNever) { ok = false; r.push("Nur für Personen, die noch nie Kunde waren. Du warst " + at(i.bank) + " schon Kunde."); }
    else if (i.cancel) {
      const f = iso(addM(i.cancel, lock));
      if (f > today) { ok = false; r.push("Du warst " + at(i.bank) + " schon Kunde. Sperrfrist: Neukunde erst wieder ab " + fmt(f) + "."); }
      else r.push("Früher Kunde, aber die Sperrfrist ist vorbei.");
    }
    else { ok = false; r.push("Du warst hier schon Kunde (Aktion erledigt). Ohne Kündigungsdatum lässt sich die Sperrfrist nicht prüfen."); }
  });
  (P.history || []).forEach((h) => {
    if (!hit(h.bank)) return;
    const prod = Array.isArray(h.prod) ? h.prod : [];
    if (o.lockScope === "konto" && prod.length && prod.indexOf("giro") < 0) {
      r.push("Bei " + nm(h.bank) + " hattest du kein Girokonto. Laut Bedingungen zählt nur ein früheres Girokonto.");
      return;
    }
    if (o.lockNever) { ok = false; r.push("Nur für Personen, die noch nie Kunde waren. Du warst " + at(h.bank) + " schon Kunde."); return; }
    if (!h.closed) { ok = false; r.push("Du hast noch ein Konto bei " + nm(h.bank) + "."); }
    else {
      const f = iso(addM(h.closed, lock));
      if (f > today) { ok = false; r.push("Sperrfrist: Gekündigt am " + fmt(h.closed) + ", Neukunde erst wieder ab " + fmt(f) + "."); }
      else r.push("Früher Kunde, aber die Sperrfrist ist vorbei.");
    }
  });
  if (ok) {
    if (a !== null) r.unshift("Alter passt (" + a + " Jahre, gefordert: " + ageTxt(o) + ").");
    if (!r.some((x) => /Sperrfrist|Kunde|Girokonto/.test(x))) r.push("Du warst noch nie Kunde bei " + o.bank + ".");
  }
  return { ok, warn: ok && warn, r };
}

/* Schufa-Wirkung einer Aktion (Quelle: SCHUFA, 12 Score-Kriterien, Stand 03.12.2026):
   2 = Kreditkarte, Dispo oder Kredit: Anfrage zählt, dazu ein Vertrag mit Kreditrisiko.
   1 = Girokonto oder anderes Konto: Die Bank fragt meist an, Anfrage/Abschluss zählt 12 Monate im Score.
   0 = nichts davon erkennbar. */
export function schufaLevel(o) {
  const t = (o.cond || "") + " " + (o.su || "");
  if (o.schufa || /kreditkarte|dispo|kredit/i.test(t)) return 2;
  if (/giro|konto/i.test(t)) return 1;
  return 0;
}
export function schufa(o) { return schufaLevel(o) > 0; }
