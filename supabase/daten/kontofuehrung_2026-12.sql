-- Kontoführung der vorhandenen Aktionen: wann ist das Konto kostenlos, was kostet es sonst?
-- Erst ausführen, wenn 0010_kontofuehrung.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- Aktionen, bei denen die Kontoführung schon eingetragen ist (z. B. im Admin-Bereich), bleiben unverändert.
-- Nur aus offiziellen Seiten der Banken, abgerufen am 05.12.2026:
--   comdirect:   Preis- und Leistungsverzeichnis gültig ab 15.07.2026 (comdirect.de/cms/docs/cori7105.pdf),
--                Girokonto Aktiv; comdirect.de/faq/girokonto-bedingungen
--   1822direkt:  1822direkt.de/girokonto/ („Konditionen im Überblick“)
--   DKB:         dkb.de/privatkunden/girokonto (FAQ „Wann ist mein Girokonto kostenlos?“)
--   Commerzbank: Entgeltinformation GiroKonto (commerzbank.de/portal/media/efw-dokumente/ent_girokonto.pdf)
--   Postbank:    postbank.de/privatkunden/produkte/konten-karten/girokonten.html
--   Deutsche Bank: deutsche-bank.de/pk/konto-und-karte/konten-im-ueberblick/konten-im-vergleich.html
-- ING und Consorsbank fehlen: Ihre Seiten ließen sich nicht abrufen. Bitte im Admin-Bereich nachtragen
-- (Aktion bearbeiten → Kontoführung), sobald die Bedingungen geprüft sind.

update public.offers o set fee = v.fee, free_in = v.free_in, free_age = v.free_age, free_edu = v.free_edu, fee_note = v.note
from (values
  ('comdirect', '2027-02-14', 4.90, 700, 28, true,
   'Auch kostenlos mit 3 Zahlungen per Apple Pay oder Google Pay oder 1 Trade bzw. Wertpapiersparplan im Monat. Bargeld, Gutschriften aus dem Ausland und eigene comdirect-Konten zählen nicht als Geldeingang.'),
  ('1822direkt', '2026-12-07', 4.90, 700, 30, false, null),
  ('DKB', '2026-12-14', 4.50, 700, 28, false,
   'Gilt für das erste DKB-Girokonto. Die 700 € dürfen aus mehreren Eingängen bestehen. Die Visa Kreditkarte kostet zusätzlich 2,49 € im Monat.'),
  ('Postbank', '2026-12-30', 5.90, 900, null, false,
   'Werte für Giro pur. Giro start direkt ist bis einschließlich 21 Jahre ohne Grundpreis. Giro extra plus ist ab 3.000 € Geldeingang im Monat ohne Grundpreis, sonst 11,90 €.'),
  ('Deutsche Bank', '2026-12-31', 6.90, null, null, false,
   'Werte für das AktivKonto. Das Junge Konto ist ohne Grundpreis für Schüler, Azubis, Studierende und Bundesfreiwillige bis 30 Jahre mit Meldeadresse in der EU.')
) as v(bank, until, fee, free_in, free_age, free_edu, note)
where o.bank = v.bank and o.valid_until = v.until::date
  and o.fee is null and o.free_in is null and o.free_age is null and o.fee_note is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set fee = 4.90,
  fee_note = 'Kostenlos in jedem Monat mit Vermögenswerten ab 50.000 € (Konten und Depot unter einer Kundennummer). Die ersten 3 Monate kostet das Konto nichts.'
where bank = 'Commerzbank' and valid_until is null
  and fee is null and free_in is null and free_age is null and fee_note is null;
