/* Berechtigungs-Check: Darf diese Person bei dieser Prämienaktion mitmachen? */
import { age, addM, iso, fmt, same } from "./util.js";

export function ageTxt(o) {
  return o.minAge && o.maxAge ? o.minAge + " bis " + o.maxAge + " Jahre"
    : o.minAge ? "ab " + o.minAge + " Jahren"
    : o.maxAge ? "bis " + o.maxAge + " Jahre" : "keine Vorgabe";
}

/**
 * @param o       Aktion aus dem Pool ({bank, minAge, maxAge, lock})
 * @param ctx     {profile:{birth, history:[{bank, closed}]}, items:[{bank, stage, cancel}], today:"JJJJ-MM-TT"}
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
  (ctx.items || []).forEach((i) => {
    if (!same(i.bank, o.bank)) return;
    if (i.stage < 4) { ok = false; r.push("Bei " + o.bank + " läuft schon eine Aktion von dir."); }
    else if (i.cancel) {
      const f = iso(addM(i.cancel, lock));
      if (f > today) { ok = false; r.push("Du warst hier schon Kunde. Sperrfrist: Neukunde erst wieder ab " + fmt(f) + "."); }
      else r.push("Früher Kunde, aber die Sperrfrist ist vorbei.");
    }
    else { ok = false; r.push("Du warst hier schon Kunde (Aktion erledigt). Ohne Kündigungsdatum lässt sich die Sperrfrist nicht prüfen."); }
  });
  (P.history || []).forEach((h) => {
    if (!same(h.bank, o.bank)) return;
    if (!h.closed) { ok = false; r.push("Du hast noch ein Konto bei " + o.bank + "."); }
    else {
      const f = iso(addM(h.closed, lock));
      if (f > today) { ok = false; r.push("Sperrfrist: Gekündigt am " + fmt(h.closed) + ", Neukunde erst wieder ab " + fmt(f) + "."); }
      else r.push("Früher Kunde, aber die Sperrfrist ist vorbei.");
    }
  });
  if (ok) {
    if (a !== null) r.unshift("Alter passt (" + a + " Jahre, gefordert: " + ageTxt(o) + ").");
    if (!r.some((x) => /Sperrfrist|Kunde/.test(x))) r.push("Du warst noch nie Kunde bei " + o.bank + ".");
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
