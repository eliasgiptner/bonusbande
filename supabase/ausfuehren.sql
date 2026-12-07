-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/daten/werber_praemien_2026-12b.sql
-- ============================================================
-- Werber-Prämien nachgetragen (Felder aus 0013_werber_praemie.sql), abgerufen am 07.12.2026.
-- Kann gefahrlos mehrfach laufen. Leer (null) = nicht sicher belegt. ref_parts = nur, was die geworbene
-- Person ZUSÄTZLICH zu ihren eigenen Bedingungen erfüllen muss. ref_days zählt ab ref_when.
--
-- Quellen (Bank-Seiten):
--   ING          ing.de/hilfe/produkte/kwk/: „Black Deal: Girokonto für 75 € weiterempfehlen“ (Wunschprämie, Ende der
--                Aktion dort nicht genannt; die Aktion in Prämio läuft bis 15.12.2026).
--                ing.de/girokonto/teilnahmebedingungen/: „6 Wochen nach Eröffnung hat der / die Geworbene das
--                Girokonto genutzt und mindestens 250 Euro darauf eingezahlt.“ „Die Auszahlung erfolgt nach ca.
--                10 Werktagen, nachdem die Teilnahmebedingungen erfüllt sind.“ → 6 Wochen + 2 Wochen = 56 Tage
--                ab Eröffnung.
--   comdirect    comdirect.de/cms/cori5067_kwk_bedingung.html: Geworbene(r) muss „innerhalb von 6 Monaten nach
--                Kundenwerbung das eröffnete Konto/Depot aktiv nutzen, d. h. Geld oder Wertpapiere im Wert von
--                mindestens 25 Euro dorthin übertragen“ (deckt die eigene Bedingung, 5 Buchungen ab 25 €, ab).
--                Geldprämie „etwa 1 Woche“ nach Erfüllung. Betrag: 20 € Geldprämie; die Sonderprämie 75 € gilt
--                nur für Werbungen vom 03.11. bis 15.12.2026 mit Nutzung bis 12.01.2027, die Aktion in Prämio
--                läuft bis 14.02.2027. Daher 20 €; der Werber kann den Betrag beim Eintragen ändern.
--   Consorsbank  consorsbank.de/web/Service/Freunde-werben: „Sie empfehlen, wir danken: mit 100 Euro Prämie“.
--                Prämie, wenn der Neukunde „innerhalb von 4 Wochen nach Kontoeröffnung“ u. a. eine „Überweisung in
--                Höhe von mindestens 700 Euro von einem Fremdbankkonto auf das Girokonto“ macht (die eigene
--                Bedingung verlangt Eingänge über 4 Monate, nicht zwingend in den ersten 4 Wochen).
--                „Zwischen Kontoeröffnung Ihres geworbenen Neukunden und dem Erhalt der Prämie können bis zu
--                14 Wochen vergehen.“ → 98 Tage ab Eröffnung.
-- Weiter offen: 1822direkt (Aktion endet am 07.12.2026, Zahlungszeitpunkt nicht genannt), BBVA (Seite blockt).

update public.offers o set ref_bonus = f.rb, ref_when = f.rw, ref_days = f.rd, ref_parts = f.rp::jsonb
from (values
  -- Bank,        Aktion bis,   Prämie, wann,         Tage, zusätzliche Bausteine
  ('ING',         '2026-12-15', 75,     'eroeffnung',  56,
   '[{"t":"geld","n":1,"min":250,"txt":"Innerhalb von 6 Wochen nach der Eröffnung mindestens 250 € einzahlen und das Konto nutzen."}]'),
  ('comdirect',   '2027-02-14', 20,     'bedingungen', 7,    null),
  ('Consorsbank', '2027-01-31', 100,    'eroeffnung',  98,
   '[{"t":"geld","n":1,"min":700,"txt":"Innerhalb von 4 Wochen nach der Eröffnung mindestens 700 € von einem Konto bei einer anderen Bank überweisen."}]')
) as f(bank, until, rb, rw, rd, rp)
where o.bank = f.bank and o.valid_until is not distinct from f.until::date;

