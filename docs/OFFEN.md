# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten

- [ ] Im Supabase SQL Editor **`supabase/ausfuehren.sql`** komplett einfügen und ausführen (eine Datei mit allem, was noch offen ist: Werbelink-Portfolio, Werbe-Arten, Bedingungs-Bausteine, Kontoführung samt Daten, einheitliche Angaben je Aktion). Danach Bescheid sagen, dann wird die Liste geleert.
- [ ] Bestehende Aktionen mit den neuen Angaben nachrecherchieren (Aktionscode, Neukunden-Regel, Bankgruppe, kombinierbar mit Werben, Eröffnungsweg, Quelle).
- [ ] Weitere Bankgruppen in `src/lib/banks.js` eintragen, sobald belegt (z. B. Consorsbank und DAB BNP Paribas, maxblue, onvista bank). Bisher belegt: Commerzbank mit comdirect, Deutsche Bank mit Postbank und norisbank.
- [ ] ING-Kontoführung (aus Finanztip) bei Gelegenheit mit der Seite der Bank abgleichen.

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt
