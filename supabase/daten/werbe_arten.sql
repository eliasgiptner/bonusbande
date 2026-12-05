-- Werbe-Arten der Banken (bank_info), nur aus offiziellen Bedingungen der Bank.
-- Erst ausführen, wenn 0008_werbe_arten.sql gelaufen ist. Kann gefahrlos mehrfach laufen
-- (vorhandene Einträge derselben Bank werden aktualisiert).
--
-- Spalten: ref_kind link | einzeln | nachtraeglich | angabe
--          ref_max  0 = unbegrenzt, null = steht nicht in den Bedingungen
--          ref_period monat | quartal | jahr | gesamt
--          claim_months  Frist zum Melden (nachtraeglich) bzw. zur Code-Eingabe, in Monaten nach der Eröffnung
-- Neue Banken: eine Zeile in "values" ergänzen. Anleitung: docs/ANGEBOTE.md

insert into public.bank_info (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source, checked_at)
select v.bank, v.kind, v.max_n, v.period, v.claim, v.note, v.source, v.checked::date
from (values
  -- Postbank Freundschaftswerbung, Teilnahmebedingungen Stand 01.01.2026, abgerufen 05.12.2026:
  -- kein Link, Werber beantragt die Prämie über „Jetzt Prämie sichern“ (online oder Filiale),
  -- „innerhalb von 3 Monaten nach Produkteröffnung“, „jährlich bis zu 10 Personen“.
  -- Der Werber braucht Name, Adresse und Filial-/Kundennummer der geworbenen Person.
  ('Postbank', 'nachtraeglich', 10, 'jahr', 3,
   'Der Werber beantragt die Prämie nach deiner Eröffnung über „Jetzt Prämie sichern“ auf postbank.de oder in der Filiale. Dafür braucht er deinen Namen, deine Adresse und deine Kundennummer.',
   'https://www.postbank.de/privatkunden/produkte/konten-karten/girokonten/freundschaftswerbung.html', '2026-12-05')
) as v(bank, kind, max_n, period, claim, note, source, checked)
on conflict (public.bank_norm(bank)) do update set
  ref_kind = excluded.ref_kind, ref_max = excluded.ref_max, ref_period = excluded.ref_period,
  claim_months = excluded.claim_months, ref_note = excluded.ref_note, source = excluded.source,
  checked_at = excluded.checked_at, updated_at = now();
