-- Kontoführung für ING und Consorsbank (ihre eigenen Seiten blocken automatische Abrufe).
-- Erst ausführen, wenn 0010_kontofuehrung.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- schon eingetragene Werte (z. B. im Admin-Bereich) bleiben unverändert.
-- Quellen nach docs/ANGEBOTE.md, Stufe 2 (nicht die Bank selbst), abgerufen am 05.12.2026:
--   Finanztip, „Girokonto-Vergleich 12/2026“ (finanztip.de/girokonto/):
--     ING: „kostenlos – falls regelmäßig 1.000 Euro darauf eingehen. Ist dies nicht der Fall, musst Du 4,90 Euro
--          bezahlen. Du musst die Gebühr ebenfalls nicht zahlen, wenn Du noch nicht 28 bist.“
--     Consorsbank: „regelmäßig 700 Euro jeden Monat … Geschieht das nicht, kostet es Dich vier Euro im Monat …
--          Auch wenn Du unter 31 Jahre alt bist, verzichtet die Bank auf die Kontoführungsgebühr.“
--   Biallo (biallo.de/girokonto/) bestätigt die Consorsbank: „keine Kontoführungsgebühr unter 31 Jahren oder bei
--          mehr als 700 Euro Geldeingang“.
-- ING nur aus einer Quelle: bei Gelegenheit mit ing.de/girokonto/konditionen/ abgleichen.

update public.offers o set fee = v.fee, free_in = v.free_in, free_age = v.free_age
from (values
  ('ING', '2026-12-15', 4.90, 1000, 28),
  ('Consorsbank', '2027-01-31', 4.00, 700, 31)
) as v(bank, until, fee, free_in, free_age)
where o.bank = v.bank and o.valid_until = v.until::date
  and o.fee is null and o.free_in is null and o.free_age is null and o.fee_note is null;
