-- Werber-Prämien je Aktion (Felder aus 0013_werber_praemie.sql), abgerufen am 05.12.2026.
-- Erst ausführen, wenn 0013_werber_praemie.sql gelaufen ist. Kann gefahrlos mehrfach laufen.
-- Leer (null) = nicht sicher belegt. ref_parts = nur, was die geworbene Person ZUSÄTZLICH zu ihren
-- eigenen Bedingungen erfüllen muss.
--
-- Quellen (Bank-Seiten, wenn nicht anders gesagt):
--   Commerzbank         commerzbank.de/hilfe/digital-banking/kunden-werben-kunden/: „GiroKonto: 100 € Prämie“;
--                       Geworbener nutzt das Konto 3 Monate aktiv („mind. 5 monatliche Buchungen über je 25€“), wie in
--                       der eigenen Aktion. Gutschrift „ca. 12–15 Wochen nach Eingang des Produktantrags“; die
--                       Bedingungen dauern 3 Monate, also rund 2 Wochen danach (ref_days abgeleitet).
--   Postbank            postbank.de/…/girokonten/freundschaftswerbung.html (Stand 1. Januar 2026): 25 € je Girokonto;
--                       Geworbener: „ein einmaliger Mindesteingang von 500 Euro innerhalb von 8 Wochen nach Abschluss“
--                       (die eigene Aktion verlangt keinen Geldeingang). Prämie „nach ca. 4 Wochen“.
--   Deutsche Bank       deutsche-bank.de/pfb/data/docs/kunden-empfehlen-kunden-praemienangebot-deutsche-bank.pdf
--                       (Formular, Stand 09/21): 30 € aufs Konto (oder Sachprämie), bei AktivKonto/BestKonto
--                       „Mindesteinlage / -eingang 500 Euro“, Prämie „nach ca. 4 Wochen“. 30 € bestätigen auch
--                       praemien-programme.de (Stand 10/2026) und kontofinder.de.
--   1822direkt          1822direkt.de/service/kunden-werben-kunden/girodirekt-weiterempfehlen/: „GiroDirekt
--                       weiterempfehlen und 130 € sichern“. Bedingungen und Auszahlung stehen dort nicht: leer.
--   Berliner Volksbank  berliner-volksbank.de/privatkunden/kunden-werben-kunden.html (Teilnahmebedingungen Stand
--                       07.10.2026): 100 € je Weiterempfehlung (Girokonto, Konto blauorange); zählt, sobald der
--                       Vertrag zustande kommt. „dauert es 6 bis 8 Wochen, bis die Prämie ausgezahlt wird“.
--   UmweltBank          umweltbank.de/service/freunde-werben/ (Stand 05.06.2026): 50 € fürs Girokonto; Geworbener
--                       nutzt es 3 Monate aktiv (5 Buchungen je Monat oder 15 insgesamt) und willigt in Anrufe/E-Mails
--                       ein (3 Monate nicht widerrufen). Gutschrift „innerhalb von 4 Wochen nach Erfüllung“.
--   BBBank              bbbank.de/privatkunden/girokonto/kunden-werben-kunden.html (Aktionsstart 01.07.2026): 100 € für
--                       BBBank-Girokonto/Junges Konto; 3 Geldeingänge je 500 € und 2 Lastschriften in den ersten
--                       3 Monaten (wie die eigene Aktion). Auszahlung „bis zu 8 Wochen“ nach Erfüllung.
--   PSD RheinNeckarSaar psd-rheinneckarsaar.de/ihre-psd-bank/kunden-werben-kunden.html: 50 € fürs erste
--                       Gehaltsgirokonto; „im Folgemonat nach dem ersten Gehaltseingang“ (wie die eigene Bedingung).
--   BBVA                bbva.de/privat/aktionen/freunde-werben.html (laut Suchauszug, Seite blockt Abrufe): 30 € je
--                       Freund, Geworbener zahlt innerhalb von 90 Tagen mit der Debitkarte (wie die eigene Aktion).
--                       Wann die Bank zahlt: nicht belegt.
-- Nicht eingetragen (nicht sicher belegt oder widersprüchlich): ING (75 € galten laut mehreren Seiten nur bis
-- 30.11.2026, Bank-Seite blockt), comdirect (75 € nur für Werbungen bis 15.12.2026, Bank-Seite ohne Inhalt),
-- Consorsbank (30 € oder 100 €, Bank-Seite blockt), DKB (Aktion ist eine Kreditkarte, Werben gilt fürs Girokonto),
-- Volkswagen Bank (kein Werbeprogramm auf der Bank-Seite gefunden).

update public.offers o set ref_bonus = f.rb, ref_when = f.rw, ref_days = f.rd, ref_parts = f.rp::jsonb
from (values
  -- Bank,                     Aktion bis,   Prämie, wann,         Tage, zusätzliche Bausteine
  ('Commerzbank',              null,         100,    'bedingungen', 14,   null),
  ('Postbank',                 '2026-12-30', 25,     'eroeffnung',  28,
   '[{"t":"geld","n":1,"min":500,"txt":"Einmal mindestens 500 € innerhalb von 8 Wochen nach der Eröffnung."}]'),
  ('Deutsche Bank',            '2026-12-31', 30,     'eroeffnung',  28,
   '[{"t":"geld","n":1,"min":500,"txt":"Mindesteinlage bzw. -eingang 500 € (AktivKonto, BestKonto)."}]'),
  ('1822direkt',               '2026-12-07', 130,    null,          null, null),
  ('Berliner Volksbank',       '2026-12-16', 100,    'eroeffnung',  56,   null),
  ('Berliner Volksbank',       '2027-01-28', 100,    'eroeffnung',  56,   null),
  ('UmweltBank',               null,         50,     'eroeffnung',  28,
   '[{"t":"trans","n":15,"bis_m":3,"txt":"In den ersten 3 Monaten 5 Buchungen je Monat oder 15 insgesamt."},
     {"t":"einw","n":1,"txt":"Anrufe und E-Mails zu Produkten der UmweltBank erlauben, 3 Monate nicht widerrufen."}]'),
  ('BBBank',                   null,         100,    'bedingungen', 56,   null),
  ('PSD Bank RheinNeckarSaar', '2026-12-31', 50,     'bedingungen', 31,   null),
  ('BBVA',                     '2026-12-31', 30,     'bedingungen', null, null)
) as f(bank, until, rb, rw, rd, rp)
where o.bank = f.bank and o.valid_until is not distinct from f.until::date;
