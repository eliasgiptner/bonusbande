-- Weitere Prämienaktionen (Stand 05.12.2026), mit allen Angaben (Fristen, Bausteine, Kontoführung, Details).
-- Erst ausführen, wenn 0011_aktion_details.sql gelaufen ist (steht in derselben Sammeldatei davor).
-- Kann gefahrlos mehrfach laufen (eine Aktion nur, wenn es für dieselbe Bank mit demselben Enddatum noch keine gibt).
-- Quellen, abgerufen am 05.12.2026:
--   Volkswagen Bank  volkswagenbank.de/girokonto-kreditkarte/girokonto.html (Fußnote 1): 200 € bis 30.12.2026 „nur für das
--                    erste Girokonto in Kombination mit einer kostenpflichtigen Visa Card (Jahresgebühr 33 Euro), sofern in den
--                    letzten 12 Monaten kein Girokonto bei der Volkswagen Bank oder Audi Bank … geführt wurde. In den ersten
--                    sechs Monaten … mindestens 1.000 Euro in einer Summe in drei aufeinanderfolgenden Monaten … Ausgenommen
--                    sind Geldeingänge von Ihren eigenen bei der Volkswagen Bank oder Audi Bank geführten Konten. Die Gutschrift
--                    erfolgt vier Wochen nach dem dritten Geldeingang“. Kontoführung 3 € im Monat.
--   PSD Bank RheinNeckarSaar  psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html
--                    (Fußnote 2): „100 Euro Extra Bonus für Neueröffnung des ersten PSD GiroKomfort-Kontos mit regelmäßigem
--                    monatlichen Gehaltseingang. Als Gehalt gelten auch Mieteinnahmen, Kindergeld oder Rente/Pension. … innerhalb
--                    von einem Monat nach dem ersten Gehaltseingang … Der erste Gehaltseingang muss innerhalb von 3 Monaten
--                    erfolgen.“ „Erstes“ Konto: lock_never mit lock_scope 'konto' (ein früheres Girokonto dort schließt aus).
--                    Bis 31.12.2026; erstes Jahr ohne Kontoführung, danach 4,90 € im Monat.
--   BBVA             Die Seite der Bank blockt automatische Abrufe. Nach der Regel in docs/ANGEBOTE.md (mehrere aktuelle
--                    Quellen stimmen überein): konto.org (Anbieterseite und Liste „Neukundenaktionen im Dezember“: 40 € mit
--                    Code „BONUS“ auf der letzten Antragsseite, gültig bis 31.12.2026), dealdoktor.de, schnaeppchenfuchs.com
--                    und reisetopia.de (40 € mit Code BONUS; Auszahlung nach der ersten Kartenzahlung innerhalb von 90 Tagen),
--                    BBVA-Seite „Freunde werben“ (40 € für Code + Kartenzahlung in 90 Tagen). Neukunden-Regel und
--                    Sperrfrist stehen in keiner Quelle: leer.

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months,
  ref_limit, schufa, status, reviewed_at, cond_months, payout_months, keep_months, parts,
  fee, free_in, free_age, free_edu, fee_note,
  lock_never, lock_scope, lock_banks, product, payout_kind, payout_note, promo_code, open_via, source, checked_at)
select v.bank, v.amount, v.cond, 0, '', v.link, v.until::date, 18, 0, v.lock, 0, v.schufa, 'ok', now(),
  v.cm, v.pm::int, null, v.parts::jsonb, v.fee::numeric, null, null, false, v.fee_note,
  v.bank = 'PSD Bank RheinNeckarSaar', v.scope, v.lbanks, v.product, 'geld', v.note, v.code, v.via, v.src, '2026-12-05'
from (values
  ('Volkswagen Bank', 200,
   'Erstes Girokonto zusammen mit der kostenpflichtigen Volkswagen Visa Card (33 € im Jahr) eröffnen. In den ersten 6 Monaten in 3 aufeinanderfolgenden Monaten je mindestens 1.000 € in einer Summe eingehen lassen, nicht von eigenen Konten bei Volkswagen Bank oder Audi Bank.',
   'https://www.volkswagenbank.de/girokonto-kreditkarte/girokonto.html', '2026-12-30', 12, true, 6, null,
   '[{"t":"karte_ant","n":1,"txt":"Volkswagen Visa Card (33 € im Jahr), nicht die kostenlose Visa Card pur."},
     {"t":"geld","n":3,"mon":true,"folge":true,"min":1000,"bis_m":6,"txt":"Je in einer Summe. Eigene Konten bei Volkswagen Bank oder Audi Bank zählen nicht."}]',
   3.00, 'Die Volkswagen Visa Card kostet zusätzlich 33 € im Jahr.',
   'konto', 'Audi Bank', 'Erstes Volkswagen Girokonto mit Volkswagen Visa Card',
   'Vier Wochen nach dem dritten Geldeingang aufs Girokonto', null, null,
   'https://www.volkswagenbank.de/girokonto-kreditkarte/girokonto.html'),
  ('PSD Bank RheinNeckarSaar', 100,
   'Erstes PSD GiroKomfort-Konto bis 31.12.2026 eröffnen. Innerhalb von 3 Monaten der erste regelmäßige Gehaltseingang (auch Miete, Kindergeld, Rente oder Pension).',
   'https://www.psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html', '2026-12-31', 0, false, 3, null,
   '[{"t":"geld","n":1,"bis_m":3,"txt":"Gehalt, Miete, Kindergeld, Rente oder Pension; danach regelmäßig monatlich."}]',
   4.90, 'Bei Eröffnung bis 31.12.2026 im ersten Jahr kostenlos.',
   'konto', null, 'Erstes PSD GiroKomfort-Konto',
   'Innerhalb eines Monats nach dem ersten Gehaltseingang', null, null,
   'https://www.psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html'),
  ('BBVA', 40,
   'Girokonto online eröffnen und auf der letzten Antragsseite den Code BONUS eingeben. Innerhalb von 90 Tagen einmal mit der BBVA-Debitkarte zahlen. Angaben laut konto.org und Deal-Seiten, von der Bank nicht abrufbar; eine Sperrfrist für frühere Kunden nennt keine Quelle.',
   'https://www.bbva.de/', '2026-12-31', 0, false, 3, null,
   '[{"t":"karte","n":1,"bis_m":3,"txt":"Innerhalb von 90 Tagen, mit der BBVA-Debitkarte."}]',
   null, null,
   null, null, 'Girokonto',
   'Nach der ersten Kartenzahlung', 'BONUS', 'online',
   'https://www.konto.org/girokonto/girokonto-anbieter/bbva-girokonto/')
) as v(bank, amount, cond, link, until, lock, schufa, cm, pm, parts, fee, fee_note,
       scope, lbanks, product, note, code, via, src)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until is not distinct from v.until::date
);
