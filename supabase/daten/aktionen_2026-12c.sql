-- Neue Prämienaktionen (Stand 05.12.2026), mit allen Angaben (Fristen, Bausteine, Kontoführung, Details).
-- Erst ausführen, wenn 0011_aktion_details.sql gelaufen ist (steht in derselben Sammeldatei davor).
-- Kann gefahrlos mehrfach laufen: Eine Aktion wird nur angelegt, wenn es für dieselbe Bank mit demselben
-- Enddatum noch keine gibt. Gefunden über konto.org (nur Hinweis), alle Angaben aus den Teilnahmebedingungen
-- auf der Seite der Bank, abgerufen am 05.12.2026:
--   Berliner Volksbank  berliner-volksbank.de/privatkunden/girokonto-karten/kostenloses-girokonto.html (blauorange, 300 €)
--                       berliner-volksbank.de/privatkunden/girokonto-karten/girokonto.html (Girokonto, 200 €)
--                       „Es darf in den letzten 24 Monaten keine Kundenverbindung bei der Berliner Volksbank bestanden
--                       haben.“ „… nicht mit anderen Prämien, Boni oder sonstigen Aktionen kombinierbar.“ Basiskonten
--                       ausgenommen. blauorange „für alle von 18 bis 29 Jahren“, Kontoführung unter 30 kostenlos;
--                       Girokonto 3,95 € im Monat. Beide mit Kreditkarte („Bonität vorausgesetzt“).
--                       Geldeingänge: „Ab dem 2. Monat nach der Kontoeröffnung … (Beispiel: … am 27. Mai eröffnet …
--                       ab Juli“), daher ab_m 3; bis_m 6 endet etwas vor Ende des 5. Zählmonats (lieber zu früh).
--   UmweltBank          umweltbank.de/konto-karte/praemie/ (Bedingungen Stand 19.10.2026): 100 € aufs Girokonto, dazu
--                       50 € Spende an den NABU; ausgeschlossen, wer in den letzten 6 Monaten ein Girokonto dort hatte.
--                       Konto in den ersten 12 Monaten kostenlos, danach 4,90 €; Kreditkarte wird ausgegeben.
--   BBBank              bbbank.de/privatkunden/girokonto.html: Junges Girokonto (18–29) und Girokonto (ab 30), nur in
--                       der Filiale; 25 € für die Eröffnung, weitere 125 € bei 3 monatlichen Geldeingängen ab 500 € und
--                       2 Lastschriften in den ersten 3 Monaten; Neukunde = kein Girokonto in den letzten 24 Monaten.
-- Nicht dabei: BBVA (40 € mit Aktionscode) und Volkswagen Bank (200 €), weil sich die Seiten der Banken nicht
-- abrufen ließen; das Online-Konto der BBBank (50 €), weil die Bedingungen dort nicht vollständig stehen.

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months,
  ref_limit, schufa, status, reviewed_at, cond_months, payout_months, keep_months, parts,
  fee, free_in, free_age, free_edu, fee_note,
  lock_never, lock_scope, product, payout_kind, payout_note, open_via, ref_combo, source, checked_at)
select v.bank, v.amount, v.cond, 0, '', v.link, v.until::date, 18, v.max_age, v.lock, 0, v.schufa, 'ok', now(),
  v.cm, v.pm, null, v.parts::jsonb, v.fee, null, v.free_age, false, v.fee_note,
  false, v.scope, v.product, 'geld', v.note, v.via, v.combo, v.link, '2026-12-05'
from (values
  ('Berliner Volksbank', 300,
   'Girokonto blauorange online eröffnen (18 bis 29 Jahre). Ab dem 2. Monat nach der Eröffnung (Beispiel der Bank: Eröffnung am 27. Mai, gezählt wird ab Juli) 5 Monate lang je mindestens 400 € Geldeingang in einer Zahlung. In den ersten 4 Wochen Werbung per Telefon und E-Mail zustimmen und bis zum Bonus nicht widerrufen.',
   'https://www.berliner-volksbank.de/privatkunden/girokonto-karten/kostenloses-girokonto.html', '2026-12-16', 29, 24, true,
   6, 8,
   '[{"t":"geld","n":5,"mon":true,"min":400,"ab_m":3,"bis_m":6,"txt":"Jeweils in einer Zahlung, nicht aufgeteilt."},
     {"t":"einw","n":1,"bis_m":1,"txt":"Telefon und E-Mail, in den ersten 4 Wochen; bis zum Bonus nicht widerrufen."}]',
   null::numeric, 30, null,
   'alle', 'Girokonto blauorange (kein Basiskonto, kein P-Konto in den ersten 6 Monaten)',
   'Spätestens im 8. Monat aufs neue Girokonto', 'online', false),
  ('Berliner Volksbank', 200,
   'Girokonto online eröffnen. Ab dem 2. Monat nach der Eröffnung (Beispiel der Bank: Eröffnung am 27. Mai, gezählt wird ab Juli) 5 Monate lang je mindestens 700 € Geldeingang in einer Zahlung. In den ersten 4 Wochen Werbung per Telefon und E-Mail zustimmen und bis zum Bonus nicht widerrufen.',
   'https://www.berliner-volksbank.de/privatkunden/girokonto-karten/girokonto.html', '2027-01-28', 0, 24, true,
   6, 8,
   '[{"t":"geld","n":5,"mon":true,"min":700,"ab_m":3,"bis_m":6,"txt":"Jeweils in einer Zahlung, nicht aufgeteilt."},
     {"t":"einw","n":1,"bis_m":1,"txt":"Telefon und E-Mail, in den ersten 4 Wochen; bis zum Bonus nicht widerrufen."}]',
   3.95, null, null,
   'alle', 'Girokonto (kein Basiskonto, kein P-Konto in den ersten 6 Monaten)',
   'Spätestens im 8. Monat aufs neue Girokonto', 'online', false),
  ('UmweltBank', 100,
   'Girokonto eröffnen. In den ersten 3 Monaten mindestens ein Gehalts- oder Renteneingang und der Datenverarbeitung für passende Kundenansprache zustimmen (3 Monate nicht widerrufen). Dazu spendet die Bank 50 € an den NABU.',
   'https://www.umweltbank.de/konto-karte/praemie/', null, 0, 6, true,
   3, 4,
   '[{"t":"geld","n":1,"bis_m":3,"txt":"Gehalt, Rente, Pension, BAföG, Elterngeld, Kindergeld, Bürgergeld u. a."},
     {"t":"einw","n":1,"bis_m":3,"txt":"„Einwilligung in Datenverarbeitungen für eine passende Kundenansprache“, 3 Monate nicht widerrufen."}]',
   4.90, null, 'In den ersten 12 Monaten kostenlos.',
   'konto', 'Girokonto als Einzel- oder Gemeinschaftskonto',
   'Im 4. Monat aufs Girokonto, dazu 50 € Spende an den NABU', null, null::boolean),
  ('BBBank', 150,
   'Junges Girokonto (18 bis 29) oder Girokonto (ab 30) in einer Filiale eröffnen: 25 € für die Eröffnung. Weitere 125 € bei 3 monatlichen Geldeingängen von je mindestens 500 € und 2 Lastschriften in den ersten 3 Monaten.',
   'https://www.bbbank.de/privatkunden/girokonto.html', null, 0, 24, false,
   3, null,
   '[{"t":"geld","n":3,"mon":true,"min":500,"bis_m":3,"opt":true,"amt":125},
     {"t":"lastschrift","n":2,"bis_m":3,"opt":true,"txt":"Gehört zu den 125 €."}]',
   null, null, 'Junges Girokonto bis 29 Jahre kostenlos; Girokonto bei Eröffnung bis 31.12.2026 zwei Jahre kostenlos, danach 2,95 € im Monat.',
   'konto', 'Junges Girokonto oder Girokonto (Filiale)',
   '25 € für die Eröffnung, 125 € nach den Bedingungen', 'filiale', null)
) as v(bank, amount, cond, link, until, max_age, lock, schufa, cm, pm, parts, fee, free_age, fee_note,
       scope, product, note, via, combo)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until is not distinct from v.until::date
);
