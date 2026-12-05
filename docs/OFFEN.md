# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten

- [ ] Im Supabase SQL Editor **`supabase/ausfuehren.sql`** komplett einfügen und ausführen (eine Datei mit allem, was noch offen ist: Werbelink-Portfolio, Werbe-Arten, Bedingungs-Bausteine, Kontoführung samt Daten, einheitliche Angaben je Aktion samt Daten). Danach Bescheid sagen, dann wird die Liste geleert.
- [ ] Offen gebliebene Angaben bei Gelegenheit klären: Commerzbank (zählt ein comdirect-Konto? kombinierbar mit Werben?), 1822direkt (Bedingungen nicht abrufbar), überall „kombinierbar mit Kunden werben Kunden“.
- [ ] Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (DKB) kann `lock_scope` noch nicht abbilden, bisher nur Girokonto oder alles.
- [ ] Weitere Bankgruppen in `src/lib/banks.js` eintragen, sobald belegt (z. B. Consorsbank und DAB BNP Paribas, maxblue, onvista bank). Bisher belegt: Commerzbank mit comdirect, Deutsche Bank mit Postbank und norisbank.
- [ ] ING-Kontoführung (aus Finanztip) bei Gelegenheit mit der Seite der Bank abgleichen.

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt

## Ideen

- [ ] Push-Benachrichtigungen auch für die einzelnen Bedingungen (der Kalender zeigt sie schon, `partReminders` in `src/lib/parts.js`). Bisher erinnert `push_due_reminders` (Migration 0005) nur an die Frist der ganzen Aktion.
- [ ] Werber-Prämie je Aktion recherchieren und eintragen (`ref_bonus`, `ref_when`, `ref_parts`, `ref_days`, siehe `docs/ANGEBOTE.md`). Ohne diese Angaben zeigt die App beim Werber nur den Stand der geworbenen Person, ohne Datum.
