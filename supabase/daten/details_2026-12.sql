-- Neue Angaben (0011_aktion_details.sql) für die vorhandenen Aktionen.
-- Erst ausführen, wenn 0011 gelaufen ist (steht in derselben Sammeldatei davor). Kann gefahrlos mehrfach laufen;
-- Aktionen, die schon eine Quelle haben (z. B. im Admin-Bereich bearbeitet), bleiben unverändert.
-- Nur, was in den offiziellen Bedingungen der Bank steht. Was dort nicht steht, bleibt leer (null).
-- Quellen (Teilnahmebedingungen auf der Seite der Bank):
--   ING            ing.de/girokonto/ (05.12.2026): „Die Aktion gilt nicht, wenn Sie in den letzten 12 Monaten ein
--                  Girokonto / Girokonto Future bei uns hatten … nicht für das Girokonto Junior.“ Gutschrift aufs Tagesgeldkonto.
--   Deutsche Bank  deutsche-bank.de/…/konten-im-vergleich.html (05.12.2026): „Bei erfolgreichem Online-Neuabschluss eines
--                  Deutsche Bank AktivKontos, BestKontos oder Jungen Kontos … volljährige Personen mit Hauptwohnsitz in
--                  Deutschland … in den letzten sechs Monaten … kein Girokonto der Marke Deutsche Bank geführt“.
--   Postbank       postbank.de/…/girokonten.html, Teilnahmebedingungen 222 € (05.12.2026): „Giro pur, Giro plus, Giro extra
--                  plus, Giro start direkt … Hauptwohnsitz in Deutschland … über die Website postbank.de, die Postbank App
--                  oder das Postbank Online-Banking … kein Girokonto bei der Postbank geführt“.
--   comdirect      comdirect.de/konto/girokonto.html (03.12.2026; die Seite blockt seitdem automatische Abrufe):
--                  „Neukunde ist, wer in den letzten 6 Monaten vor Kontoeröffnung nicht bereits Kunde von comdirect –
--                  eine Marke der Commerzbank AG war.“ Jedes Produkt zählt, die Marke Commerzbank ist nicht genannt.
--   Commerzbank    commerzbank.de/…/kostenloses-girokonto/ (05.12.2026): „Kein Commerzbank Girokonto in den letzten
--                  24 Monaten, Online-Kontoeröffnung“, GiroKonto 100 € Startguthaben. Ob ein comdirect-Konto zählt
--                  (comdirect ist ebenfalls die Commerzbank AG), steht nicht da: lock_group bleibt leer.
--                  KwK-Bedingungen (Stand 12.11.2026) sagen „nicht mit anderen Aktionsangeboten kombinierbar“, nennen
--                  das Startguthaben aber für dieselben Konten: unklar, ref_combo bleibt leer.
--   Consorsbank    consorsbank.de/web/Girokonto (05.12.2026): „Privatkunden, die in den letzten 6 Monaten kein Girokonto
--                  bei der Consorsbank geführt haben“; Prämie aufs neue Girokonto.
--   DKB            dkb.de/privatkunden/karten/visa-kreditkarte (05.12.2026): erste Visa Kreditkarte; gesperrt ist nur, wer
--                  in den letzten 12 Monaten eine Visa Kreditkarte der DKB hatte (lock_scope kennt nur Girokonto/alles,
--                  daher leer = vorsichtig jedes Produkt); Gutschrift am 31.01.2027 aufs Kreditkartenkonto.
--   1822direkt     Bedingungen derzeit nicht vollständig abrufbar, Aktion endet am 07.12.2026: keine neuen Angaben.
-- Kombination mit Kunden werben Kunden steht bei keiner dieser Aktionen eindeutig in den Bedingungen.

update public.offers o set
  lock_scope = v.scope, lock_group = v.grp, resident_de = v.de, product = v.product,
  payout_kind = 'geld', payout_note = v.note, open_via = v.via, source = v.src, checked_at = v.checked::date
from (values
  ('ING', '2026-12-15', 'konto', null::boolean, null::boolean, 'Girokonto oder Girokonto Future (nicht Girokonto Junior)',
   'Gutschrift aufs Extra-Konto (Tagesgeld)', null, 'https://www.ing.de/girokonto/', '2026-12-05'),
  ('Deutsche Bank', '2026-12-31', 'konto', false, true, 'AktivKonto, BestKonto oder Junges Konto',
   'Gutschrift bis spätestens Ende Februar 2027', 'online',
   'https://www.deutsche-bank.de/pk/konto-und-karte/konten-im-ueberblick/konten-im-vergleich.html', '2026-12-05'),
  ('Postbank', '2026-12-30', 'konto', false, true, 'Giro pur, Giro plus, Giro extra plus oder Giro start direkt',
   'Aufs neue Konto, spätestens im Februar 2027', 'online',
   'https://www.postbank.de/privatkunden/produkte/konten-karten/girokonten.html', '2026-12-05'),
  ('comdirect', '2027-02-14', 'alle', false, null, null,
   'Im 4. Monat nach Eröffnung aufs neue Girokonto', null, 'https://www.comdirect.de/konto/girokonto.html', '2026-12-03'),
  ('Consorsbank', '2027-01-31', 'konto', null, null, 'Erstes Consorsbank Girokonto',
   'Im Folgemonat aufs neue Girokonto', null, 'https://www.consorsbank.de/web/Girokonto', '2026-12-05'),
  ('DKB', '2026-12-14', null, null, null, 'Erste Visa Kreditkarte (nur wer in den letzten 12 Monaten keine DKB Visa Kreditkarte hatte)',
   'Am 31.01.2027 aufs Kreditkartenkonto', null, 'https://www.dkb.de/privatkunden/karten/visa-kreditkarte', '2026-12-05')
) as v(bank, until, scope, grp, de, product, note, via, src, checked)
where o.bank = v.bank and o.valid_until = v.until::date and o.source is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set
  lock_scope = 'konto', product = 'GiroKonto', payout_kind = 'geld', payout_note = 'Startguthaben',
  open_via = 'online',
  source = 'https://www.commerzbank.de/konten-zahlungsverkehr/produkte/girokonten/kostenloses-girokonto/',
  checked_at = '2026-12-05'
where bank = 'Commerzbank' and valid_until is null and source is null;
