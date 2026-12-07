# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten

- [ ] Offen gebliebene Angaben bei Gelegenheit klären: Commerzbank (zählt ein comdirect-Konto? kombinierbar mit Werben?), 1822direkt (Bedingungen nicht abrufbar), überall „kombinierbar mit Kunden werben Kunden“.
- [ ] Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (DKB) kann `lock_scope` noch nicht abbilden, bisher nur Girokonto oder alles.
- [ ] Weitere Bankgruppen in `src/lib/banks.js` eintragen, sobald belegt (z. B. Consorsbank und DAB BNP Paribas, maxblue, onvista bank). Bisher belegt: Commerzbank mit comdirect, Deutsche Bank mit Postbank und norisbank.
- [ ] ING-Kontoführung (aus Finanztip) bei Gelegenheit mit der Seite der Bank abgleichen.

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt

## Ideen

- [ ] Push-Benachrichtigungen auch für die einzelnen Bedingungen (der Kalender zeigt sie schon, `partReminders` in `src/lib/parts.js`). Bisher erinnert `push_due_reminders` (Migration 0005) nur an die Frist der ganzen Aktion.
- [ ] Werber-Prämie: Wann-Angaben für 1822direkt und BBVA fehlen noch (Seiten nennen es nicht bzw. blocken). ING, comdirect und Consorsbank stehen in `supabase/daten/werber_praemien_2026-12b.sql`, die anderen in `werber_praemien_2026-12.sql`.
