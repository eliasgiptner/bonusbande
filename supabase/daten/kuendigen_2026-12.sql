-- Kündigungsseiten der Banken (bank_info.cancel_url, Migration 0014) und Consorsbank-Link, abgerufen am 05.12.2026.
-- Erst ausführen, wenn 0014_werben_pause.sql gelaufen ist. Kann gefahrlos mehrfach laufen.
-- Nur offizielle Seiten der Bank, die erklären, wo man das Konto kündigt (oder das Formular dafür).
-- Ein Link direkt ins Online-Banking geht bei keiner Bank, dort muss man sich erst anmelden.
--
--   ING            Hilfe „Girokonto kündigen und Girokonto löschen“ (Online-Banking: Konto → mehr → Konto löschen)
--   comdirect      FAQ „Wie kann ich mein comdirect Konto kündigen?“ (Verwaltung → Meine Daten)
--   Commerzbank    Hilfe „Konto kündigen / löschen“ (Konten & Karten → Verwaltung → Kontoauflösung, oder Formular)
--   Postbank       Formular „Auflösung eines Postbank Girokontos“ (PDF); im Online-Banking geht es auch
--   Deutsche Bank  FAQ „Wie kündige ich mein Girokonto?“ (Services → Konto → Konto kündigen)
--   DKB            FAQ „Wie kündige ich meine Konten und Karten?“ (Kreditkarte: Web-Banking → Karten → Karte kündigen)
--   Consorsbank    FAQ „Wie lösche ich mein Konto oder Depot?“
--   UmweltBank     Service „Konto kündigen“ (Girokonto: unterschriebenes Formular per Post)
--   Volkswagen Bank FAQ Girokonto (Online-Banking: Girokonto → Kündigen, oder Formular)
--   BBVA           Ratgeber der Bank „Wie schließt man ein Girokonto?“ (schriftlich, z. B. per App-Nachricht)
-- Ohne eigene Seite (weggelassen): 1822direkt (nur im Online-Banking: Einstellungen → Kontenfunktionen →
-- Konto- und Depotschließung), Berliner Volksbank, BBBank, PSD Bank RheinNeckarSaar.

insert into public.bank_info (bank, cancel_url)
select v.bank, v.url from (values
  ('ING',             'https://www.ing.de/hilfe/produkte/girokonto/giroloeschen/'),
  ('comdirect',       'https://www.comdirect.de/faq/kuendigung'),
  ('Commerzbank',     'https://www.commerzbank.de/hilfe/kontoverwaltung/konto-kuendigen-loeschen/'),
  ('Postbank',        'https://www.postbank.de/dam/postbank/pdf/privatkunden/konten/Postbank-Aufloesung-eines-Girokontos-921-115-200-0923a.pdf'),
  ('Deutsche Bank',   'https://www.deutsche-bank.de/pk/service-und-kontakt/services/fragen-antworten/konto-und-debitkarten/wie-kuendige-ich-mein-girokonto.html'),
  ('DKB',             'https://www.dkb.de/fragen-antworten/wie-kuendige-ich-meine-konten-und-karten'),
  ('Consorsbank',     'https://www.consorsbank.de/web/Wissen/FAQ/kontokarten/Konto-Depot-loeschen'),
  ('UmweltBank',      'https://www.umweltbank.de/service/online-banking/konto-kuendigen/'),
  ('Volkswagen Bank', 'https://www.volkswagenbank.de/hilfe-service/fragen-antworten/girokonto.html'),
  ('BBVA',            'https://www.bbva.de/blog/finanzen-in-kuerze/girokonto-schliessen.html')
) as v(bank, url)
on conflict (public.bank_norm(bank)) do update set cancel_url = excluded.cancel_url;

-- Consorsbank: „Zur Bank“ führt auf die Seite für neue Kunden (Wunsch des Projektinhabers, 05.12.2026).
-- Die Bedingungen bleiben unter „Quelle“ verlinkt.
update public.offers set link = 'https://www.consorsbank.de/web/Service/Freunde-werben/Neukunde'
where bank = 'Consorsbank' and valid_until = '2027-01-31';
