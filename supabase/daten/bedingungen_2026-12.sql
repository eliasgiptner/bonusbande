-- Bedingungs-Bausteine für die vorhandenen Aktionen.
-- Erst ausführen, wenn 0009_bedingungen.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- Aktionen, die schon Bausteine haben (z. B. im Admin-Bereich geändert), bleiben unverändert.
-- Inhalt: nur, was in den geprüften Bedingungen dieser Aktionen steht (aktionen_2026-12.sql, -12b.sql,
-- offizielle Teilnahmebedingungen, abgerufen am 03.12.2026). Aufbau: src/lib/parts.js, docs/ANGEBOTE.md.
-- Deutsche Bank und Postbank (Neukundenaktionen) haben keine Bedingung außer der Eröffnung: keine Bausteine.

update public.offers o set parts = v.parts::jsonb
from (values
  ('ING', '2026-12-15',
   '[{"t":"geld","n":2,"mon":true,"folge":true,"min":1000,"bis_m":4,"txt":"Unter 28 Jahren je 700 €. Auch in Teilbeträgen, z. B. Gehalt, Kindergeld, BAföG."},
     {"t":"login","n":1},
     {"t":"einw","n":1,"txt":"„Tipps für Sie persönlich“ innerhalb von 4 Wochen erteilen und bis zur Prämie nicht widerrufen."}]'),
  ('comdirect', '2027-02-14',
   '[{"t":"einw","n":1,"txt":"Werbe-E-Mails der Commerzbank, bei der Eröffnung; bis zur Prämie nicht widerrufen."},
     {"t":"trans","n":5,"min":25,"bis_m":3,"txt":"Überweisung, Ein-/Auszahlung, Lastschrift oder Abheben."}]'),
  ('1822direkt', '2026-12-07',
   '[{"t":"geld","n":2,"mon":true,"folge":true,"min":700,"bis":"2027-03-31","txt":"Aus Lohn, Gehalt, Rente, Besoldung oder BAföG. Keine Eigenüberweisungen, keine Überweisungen von Privatpersonen."}]'),
  ('Consorsbank', '2027-01-31',
   '[{"t":"geld","n":3,"mon":true,"folge":true,"min":1500,"bis_m":4,"txt":"Von einer anderen Bank."},
     {"t":"einw","n":1,"bis_m":3,"txt":"E-Mail-Werbung, spätestens im 3. Monat; bis zur Gutschrift behalten."}]'),
  ('DKB', '2026-12-14',
   '[{"t":"karte","n":3,"min":5,"bis":"2027-01-15","txt":"Im Handel oder online. Abheben und Glücksspiel zählen nicht."}]')
) as v(bank, until, parts)
where o.bank = v.bank and o.valid_until = v.until::date and o.parts is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set parts = '[{"t":"trans","n":3,"mon":true,"je":5,"min":25,"bis_m":3,"txt":"Z. B. Gehalt, Miete, Energieversorger. Keine Eigenüberweisungen."},
  {"t":"einw","n":1,"bis_m":3,"txt":"Werbe-E-Mails und -Anrufe, bei der Eröffnung oder innerhalb von 3 Monaten."}]'::jsonb
where bank = 'Commerzbank' and valid_until is null and parts is null;
