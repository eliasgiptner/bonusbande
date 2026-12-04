# Offene Punkte

Was noch zu tun ist. Erledigtes einfach löschen.

## In Supabase einrichten (Anleitung: `docs/EINRICHTUNG.md`, Abschnitt 7)

- [ ] SQL `supabase/migrations/0004_namen_eindeutig.sql` ausführen (Namen nur einmal)
- [ ] SQL `supabase/migrations/0005_push.sql` ausführen (Push, Datenbank)
- [ ] SQL `supabase/migrations/0006_fristen.sql` ausführen (Fristen der Aktionen)
- [ ] Danach SQL `supabase/daten/aktionen_fristen.sql` ausführen (Fristen der aktuellen Aktionen eintragen)
- [ ] Database → Extensions: **pg_cron** und **pg_net** einschalten
- [ ] Edge Function `push` veröffentlichen (Computer mit Node.js, im Repo-Ordner):
  `npx supabase login`, dann `npx supabase functions deploy push --project-ref hykncuqwyactxyailrbi --no-verify-jwt`
- [ ] SQL `supabase/daten/push_zeitplan.sql` ausführen
- [ ] Prüfen: Table Editor → push_config → *public_key* ist nach 1–2 Minuten gefüllt
- [ ] Am Handy: Konto → Profil und Einstellungen → Benachrichtigungen einschalten (iPhone: erst zum Home-Bildschirm hinzufügen)

## Aufräumen

- [ ] Übrig gebliebenes Test-Konto löschen: Supabase → Authentication → Users → nach `praemio-test.de` suchen
- [ ] Deutsche-Bank-Aktion im eigenen Konto: in der Aktionsliste nach links wischen (einen Schritt zurück) oder die Aktion löschen (beides nimmt auch das „geschafft“ in der Community zurück)

## App

- [ ] Einführung: zeigen, wie das Wischen in der Aktionsliste funktioniert (rechts = nächster Schritt, links = zurück; bei „Konto eröffnen“ nach links = zurück in die Aktionsliste)

## Empfohlen, falls noch nicht erledigt (`docs/EINRICHTUNG.md`, Abschnitt 5 und 6)

- [ ] Authentication → URL Configuration: Site URL und Redirect URLs auf `https://komm-zur-bonusbande.vercel.app`
- [ ] Authentication → Email: Mindestlänge Passwort 8
- [ ] Eigenen E-Mail-Versand (SMTP, z. B. Resend) einrichten, damit „Passwort vergessen“ bei allen ankommt
