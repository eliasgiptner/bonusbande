-- Werbe-Arten und Werbelimits weiterer Banken (bank_info), nur aus offiziellen Angaben der Bank.
-- Damit füllt Prämio die Werben-Seite vor (ab 0017 änderbar). Kann gefahrlos mehrfach laufen.
-- Leer (null) = steht nicht in den Bedingungen bzw. nicht sicher belegt. ref_max 0 = keine Obergrenze genannt.
-- Abgerufen am 07.12.2026.
--
-- ING: „Senden Sie Ihren persönlichen "Kunden werben Kunden"-Link an Freunde oder die Familie.“ (ing.de/hilfe/produkte/kwk)
--   „Innerhalb eines Jahres bekommt der Werber für bis zu 10 neue Girokonto Kunden jeweils eine Wunschprämie.“
-- Consorsbank: persönlicher Werbungscode per E-Mail zum Weiterleiten, Freund nutzt Link und Code.
--   Auf der Seite und im FAQ steht keine Obergrenze.
-- Trade Republic: persönlicher Einladungslink. Kundenbedingungen Promotionen (DE, 07.03.2026), Ziffer 2.2.5:
--   „Ein Bestandskunde kann insgesamt maximal 40 Neukunden werben oder einen maximalen Gesamtbonusbetrag von 2.000 € erhalten.“
-- Revolut: persönlicher Empfehlungslink. Die Höchstzahl „ist in der Aktions-Einladung angegeben“ (je Einladung verschieden) → leer.
-- Commerzbank: Werbecode in der Empfehlungs-Nachricht, an mehrere Personen versendbar. Teilnahmebedingungen Stand 12.11.2026:
--   „Max. 3 Kundenwerbungen innerhalb von 3 Monaten“ (als 3 pro Quartal eingetragen).
-- DKB: „erstelle einen persönlichen Empfehlungslink“ (FAQ). Teilnahmebedingungen nicht abrufbar → Limit leer.
-- Deutsche Bank: kein Link, der Werber beantragt die Prämie „innerhalb von 3 Monaten nach Produkteröffnung der geworbenen Person“.
--   „Sie können jährlich bis zu 10 Personen werben“.
-- UmweltBank: persönlicher Empfehlungslink im Online-Banking. Bedingungen Stand 05.06.2026:
--   „Die werbende Person kann die Prämie für bis zu fünf geworbene Kund:innen pro Monat erhalten.“
-- BBBank: „Persönlichen Empfehlungslink erstellen“, „Je mehr Empfehlungen, desto mehr Prämien.“ Keine Obergrenze genannt.
-- Berliner Volksbank: Code über Tellja, „Sie können beliebig viele Empfehlungen pro Kalendermonat versenden“. Stand 07.10.2026.
-- comdirect: „Das Werben … erfolgt über die Generierung des Empfehlungslinks im Persönlichen Bereich“; der Link muss
--   „spätestens mit dem Eingang des Antrages“ verschickt sein. Keine Obergrenze genannt → Limit leer. Teilnahmebedingungen abgerufen 07.12.2026.

insert into public.bank_info (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source, checked_at)
select v.bank, v.kind, v.max_n, v.period, v.claim, v.note, v.source, v.checked::date
from (values
  ('ING', 'link', 10, 'jahr', null::integer, ''::text, 'https://www.ing.de/girokonto/teilnahmebedingungen/', '2026-12-07'),
  ('Consorsbank', 'link', 0, 'jahr', null, '', 'https://www.consorsbank.de/web/Service/Freunde-werben', '2026-12-07'),
  ('Trade Republic', 'link', 40, 'gesamt', null, '', 'https://assets.traderepublic.com/assets/files/20260307-NCP-IWD_Terms_DE.pdf', '2026-12-07'),
  ('Revolut', 'link', null, 'jahr', null, '', 'https://www.revolut.com/de-DE/legal/referrals-terms/', '2026-12-07'),
  ('Commerzbank', 'link', 3, 'quartal', null, '', 'https://www.commerzbank.de/ms/documents/de-DE/teilnahmebedingungen-kwk-kunden-werben-kunden.pdf', '2026-12-07'),
  ('DKB', 'link', null, 'jahr', null, '', 'https://www.dkb.de/fragen-antworten/wie-werbe-ich-neue-kundinnen', '2026-12-07'),
  ('Deutsche Bank', 'nachtraeglich', 10, 'jahr', 3, '',
   'https://www.deutsche-bank.de/pk/service-und-kontakt/weitere-themen-und-kooperationen/kunden-empfehlen-kunden.html', '2026-12-07'),
  ('UmweltBank', 'link', 5, 'monat', null, '', 'https://www.umweltbank.de/service/freunde-werben/', '2026-12-07'),
  ('BBBank', 'link', 0, 'jahr', null, '', 'https://www.bbbank.de/privatkunden/girokonto/kunden-werben-kunden.html', '2026-12-07'),
  ('Berliner Volksbank', 'link', 0, 'jahr', null, '', 'https://www.berliner-volksbank.de/privatkunden/kunden-werben-kunden.html', '2026-12-07'),
  ('comdirect', 'link', null, 'jahr', null, '', 'https://www.comdirect.de/cms/cori5067_kwk_bedingung.html', '2026-12-07')
) as v(bank, kind, max_n, period, claim, note, source, checked)
on conflict (public.bank_norm(bank)) do update set
  ref_kind = excluded.ref_kind, ref_max = excluded.ref_max, ref_period = excluded.ref_period,
  claim_months = excluded.claim_months, ref_note = excluded.ref_note, source = excluded.source,
  checked_at = excluded.checked_at, updated_at = now();
