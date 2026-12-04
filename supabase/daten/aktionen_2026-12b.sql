-- Weitere Prämienaktionen (Stand: 3. Dezember 2026) und die Werbeprämien für bereits eingetragene Aktionen.
-- Alle Angaben stammen von den offiziellen Seiten der Banken, abgerufen am 03.12.2026:
--   Commerzbank: commerzbank.de/konten-zahlungsverkehr/produkte/girokonten/kostenloses-girokonto/
--                und Teilnahmebedingungen Kunden werben Kunden (Stand ab 12.11.2026)
--   Consorsbank: consorsbank.de/web/Girokonto (Aktionsbedingungen auf der Seite)
--   DKB:         dkb.de/privatkunden/karten/visa-kreditkarte (Aktionsbedingungen auf der Seite)
--   Werbeprämien: ing.de/girokonto/kwk/, 1822direkt.de/service/kunden-werben-kunden/,
--                 deutsche-bank.de/pk/service-und-kontakt/weitere-themen-und-kooperationen/kunden-empfehlen-kunden.html
--
-- Vorher muss aktionen_2026-12.sql gelaufen sein (für die Werbeprämien weiter unten).
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months, ref_limit, schufa, status, reviewed_at)
select v.bank, v.amount, v.cond, v.steps, v.step_unit, v.link, v.valid_until::date, 18, 0, v.lock_months, v.ref_limit, v.schufa, 'ok', now()
from (values
  ('Commerzbank', 100,
   'GiroKonto online eröffnen (4,90 € im Monat, die ersten 3 Monate ohne Kontoführungsgebühr). 3 Monate aktiv nutzen: je Monat mindestens 5 Buchungen ab 25 € (z. B. Gehalt, Miete, Energieversorger; keine Eigenüberweisungen). In Werbe-E-Mails und -Anrufe einwilligen (bei Eröffnung oder innerhalb von 3 Monaten), mindestens 3 Monate bestehen lassen. Kein Commerzbank Girokonto in den letzten 24 Monaten. Werbeprämie: 100 € pro Empfehlung, höchstens 3 in 3 Monaten.',
   15, 'Buchungen ab 25 €', 'https://www.commerzbank.de/konten-zahlungsverkehr/produkte/girokonten/kostenloses-girokonto/', null, 24, 3, false),
  ('Consorsbank', 200,
   'Erstes Consorsbank Girokonto bis 31.01.2027 beantragen, Eröffnung bis 20.02.2027 abschließen. In den ersten 4 Monaten in 3 aufeinanderfolgenden Monaten je mindestens 1.500 € von einer anderen Bank eingehen lassen. Einwilligung in E-Mail-Werbung spätestens im 3. Monat erteilen und bis zur Gutschrift behalten. Kein Consorsbank Girokonto in den letzten 6 Monaten. Kontoführung kostenlos unter 31 Jahren oder ab 700 € Geldeingang im Monat.',
   3, 'Geldeingänge ab 1.500 €', 'https://www.consorsbank.de/web/Girokonto', '2027-01-31', 6, 0, false),
  ('DKB', 60,
   'Erste DKB Visa Kreditkarte vom 30.11. bis 14.12.2026 beantragen (2,49 € im Monat, wird über ein DKB Girokonto abgerechnet). Bis 15.01.2027 mindestens 3 Zahlungen ab 5 € im Handel oder online (Abheben und Glücksspiel zählen nicht). Keine DKB Visa Kreditkarte in den letzten 12 Monaten. Karte mindestens 365 Tage behalten, sonst kann der Bonus zurückgefordert werden. Gutschrift am 31.01.2027.',
   3, 'Kartenzahlungen ab 5 €', 'https://www.dkb.de/privatkunden/karten/visa-kreditkarte', '2026-12-14', 12, 0, true)
) as v(bank, amount, cond, steps, step_unit, link, valid_until, lock_months, ref_limit, schufa)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until is not distinct from v.valid_until::date
);

-- Werbeprämien: was die werbende Person bekommt. Wird nur angehängt, wenn es noch nicht dabei ist
-- und die Bedingungen danach höchstens 500 Zeichen haben.
update public.offers o set cond = o.cond || ' ' || w.txt
from (values
  ('ING', '2026-12-15', 'Werbeprämie für die werbende Person: 75 €.'),
  ('1822direkt', '2026-12-07', 'Werbeprämie für die werbende Person: 130 €.'),
  ('Deutsche Bank', '2026-12-31', 'Werbeprämie für die werbende Person: 30 € oder eine Sachprämie.')
) as w(bank, until, txt)
where o.bank = w.bank and o.valid_until = w.until::date
  and position('Werbeprämie' in o.cond) = 0
  and char_length(o.cond || ' ' || w.txt) <= 500;

-- Kontrolle: zeigt alle freigegebenen Aktionen
select bank, amount, valid_until, char_length(cond) as zeichen from public.offers where status = 'ok' order by valid_until nulls last, bank;
