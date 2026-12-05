# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten

- [ ] SQL `supabase/migrations/0007_bank_werbelinks.sql` ausführen (Werbelinks je Bank, Werbelink-Portfolio im Profil). Bis dahin ist die Funktion in der App einfach ausgeblendet.
- [ ] Danach SQL `supabase/migrations/0008_werbe_arten.sql` ausführen (Werbe-Arten: Einzel-Links, nachträglich melden, Limits), dann `supabase/daten/werbe_arten.sql` (Postbank). Bis dahin gibt es nur „ein Link je Bank“.
- [ ] Danach SQL `supabase/migrations/0009_bedingungen.sql` ausführen (Bedingungs-Bausteine), dann `supabase/daten/bedingungen_2026-12.sql` (Bausteine für ING, comdirect, 1822direkt, Consorsbank, DKB, Commerzbank). Bis dahin zählt die App wie bisher nur die Schritte.
- [ ] Danach SQL `supabase/migrations/0010_kontofuehrung.sql` ausführen (wann ist das Konto kostenlos?), dann `supabase/daten/kontofuehrung_2026-12.sql`. Bis dahin steht bei jeder Aktion „Kontoführung noch nicht geprüft“.
- [ ] Kontoführung für **ING** und **Consorsbank** nachtragen (Admin → Aktion bearbeiten → Kontoführung). Ihre Seiten ließen sich am 05.12.2026 nicht automatisch abrufen, deshalb steht dort noch nichts.

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt
