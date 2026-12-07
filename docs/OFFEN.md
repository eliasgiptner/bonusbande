# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten

- [ ] Commerzbank, weiter unklar (geprüft 07.12.2026): Die Startguthaben-Bedingungen nennen nur „kein Commerzbank Girokonto in den letzten 24 Monaten“, comdirect nicht. Die KwK-Bedingungen sagen „nicht mit anderen Aktionsangeboten kombinierbar“, die Girokonto-Seite wirbt aber mit „bis zu 200 € Prämie“ aus Startguthaben plus Empfehlungsprämie. Am besten beim Kundenservice nachfragen. Außerdem überall noch „kombinierbar mit Kunden werben Kunden“ prüfen.
- [ ] Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (DKB) kann `lock_scope` noch nicht abbilden, bisher nur Girokonto oder alles.

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt

## Ideen

- [ ] Push-Benachrichtigungen auch für die einzelnen Bedingungen (der Kalender zeigt sie schon, `partReminders` in `src/lib/parts.js`). Bisher erinnert `push_due_reminders` (Migration 0005) nur an die Frist der ganzen Aktion.
- [ ] Werber-Prämie: Wann-Angabe für BBVA fehlt noch (Seite blockt). 1822direkt: Aktion lief bis 07.12.2026, bei einer neuen Aktion neu prüfen. ING, comdirect und Consorsbank stehen in `supabase/daten/werber_praemien_2026-12b.sql`, die anderen in `werber_praemien_2026-12.sql`.
