-- Erste echte Prämienaktionen für den Pool (Stand: 3. Dezember 2026).
-- Alle Angaben stammen aus den offiziellen Teilnahmebedingungen auf der Website der jeweiligen Bank,
-- abgerufen am 03.12.2026. Aktionen, deren Bedingungen dort nicht vollständig stehen, sind nicht dabei.
--
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen
-- (eine Aktion wird nur angelegt, wenn es für dieselbe Bank mit demselben Enddatum noch keine gibt).
-- Im SQL Editor gehen die Aktionen direkt live (status 'ok').

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months, ref_limit, schufa, status, reviewed_at)
select v.bank, v.amount, v.cond, v.steps, v.step_unit, v.link, v.valid_until::date, v.min_age, 0, v.lock_months, 0, false, 'ok', now()
from (values
  ('ING', 200,
   'Erstes ING Girokonto bis 15.12.2026 eröffnen. In den ersten 4 Monaten 2 aufeinanderfolgende monatliche Geldeingänge (z. B. Gehalt, Kindergeld, BAföG; auch in Teilbeträgen): ab 28 Jahren je 1.000 €, unter 28 je 700 €. Mindestens 1 Login in die ING App. Einwilligung „Tipps für Sie persönlich“ innerhalb von 4 Wochen erteilen und bis zur Prämie nicht widerrufen. Nicht bei Girokonto Junior. Neukunde: kein ING Girokonto in den letzten 12 Monaten.',
   2, 'Geldeingänge', 'https://www.ing.de/girokonto/', '2026-12-15', 18, 12),
  ('Deutsche Bank', 200,
   'AktivKonto, BestKonto oder Junges Konto zwischen 02.11. und 31.12.2026 online neu eröffnen. Kein Mindest-Geldeingang. Volljährig, Hauptwohnsitz in Deutschland. Kein Deutsche Bank Girokonto in den letzten 6 Monaten. Konto mindestens 12 Monate behalten. Gutschrift bis spätestens Ende Februar 2027. Endet früher, wenn das Budget aufgebraucht ist.',
   0, '', 'https://www.deutsche-bank.de/pk/konto-und-karte/konten-im-ueberblick/konten-im-vergleich.html', '2026-12-31', 18, 6),
  ('Postbank', 222,
   'Giro pur, Giro plus, Giro extra plus oder Giro start direkt vom 09.11. bis 30.12.2026 online beantragen (Website, App oder Online-Banking). Ab 18, Hauptwohnsitz in Deutschland. Kein Postbank Girokonto in den letzten 6 Monaten. Konto mindestens 12 Monate behalten. Auszahlung spätestens im Februar 2027. Begrenztes Budget.',
   0, '', 'https://www.postbank.de/privatkunden/produkte/konten-karten/girokonten.html', '2026-12-30', 18, 6),
  ('comdirect', 250,
   'Girokonto eröffnen, Antrag bis 14.02.2027. Bei der Eröffnung in Werbe-E-Mails der Commerzbank einwilligen und bis zur Prämie nicht widerrufen. In den ersten 3 Monaten mindestens 5 Transaktionen über je 25 € oder mehr (Überweisung, Ein-/Auszahlung, Lastschrift, Abheben). Kein comdirect-Kunde in den letzten 6 Monaten. Konto mindestens 12 Monate behalten. Prämie im 4. Monat nach Eröffnung.',
   5, 'Transaktionen ab 25 €', 'https://www.comdirect.de/konto/girokonto.html', '2027-02-14', 18, 6),
  ('1822direkt', 200,
   'GiroDirekt vom 17.11. bis 07.12.2026 beantragen und bis 23.12.2026 eröffnen. Bis 31.03.2027 in 2 aufeinanderfolgenden Kalendermonaten je mindestens 700 € aus Lohn, Gehalt, Rente, Besoldung oder BAföG (keine Eigenüberweisungen, keine Überweisungen von Privatpersonen). Kein Girokonto bei 1822direkt oder Frankfurter Sparkasse in den letzten 12 Monaten. Auszahlung 12.–23.04.2027.',
   2, 'Gehaltseingänge ab 700 €', 'https://www.1822direkt.de/girokonto/', '2026-12-07', 18, 12)
) as v(bank, amount, cond, steps, step_unit, link, valid_until, min_age, lock_months)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until = v.valid_until::date
);
