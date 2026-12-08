# Prämio

Bankprämien planen, Fristen im Blick behalten und mit Freunden gemeinsam mehr rausholen.

**App öffnen:** https://komm-zur-bonusbande.vercel.app/

## Auf dem Handy installieren

- **iPhone (Safari):** Link öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Link öffnen → Menü ⋮ → „App installieren“.

Danach öffnet sich Prämio wie eine normale App und funktioniert auch ohne Internet.

## Was die App kann

- **Aktionen:** Prämien aus dem Pool starten oder eigene eintragen, Schritte abhaken, Fristen im Kalender (mit Erinnerung in Google Kalender), Karteikarten „Weitermachen“.
- **Berechtigungs-Check:** Alter, laufende Konten und Neukunden-Sperren werden vor dem Start geprüft.
- **Freigrenze und Steuern:** 256-€-Grenze im Blick, abhängig vom Einkommen.
- **Zinshopping (zuschaltbar):** Tagesgeld-Angebote vergleichen und mit Prämien verrechnen.
- **Konto:** E-Mail und Passwort, Abgleich zwischen Geräten, Passwort vergessen/ändern, Konto löschen. Die App gibt es nur mit Konto; wer sie früher ohne Konto genutzt hat, meldet sich an und seine Daten werden übernommen.
- **Community (mit Konto):** Freunde per Namen suchen und Anfragen annehmen, Prämien-Absahner des Vormonats (wer unter Freunden am meisten Prämien bekommen hat) und Punkte-Ranking unter Freunden, eigenen Werbelink nach erhaltener Prämie teilen, Werbelink-Portfolio je Bank (unter „Deine Banken“, für Freunde im Profil sichtbar und automatisch bei Aktionen dieser Bank), Werber aus dem Freundeskreis wählen, Hilfe-Chat je Aktion (Freundeskreis oder öffentlich), Geld-Partner finden, Nachricht ans Team.
- **Admin-Bereich (nur für Admins):** gemeldete Aktionen freigeben oder ablehnen, Aktionen korrigieren oder archivieren, Nachrichten bearbeiten, Tagesgeld-Zinsen pflegen.

Admin wird man, indem in Supabase in der Tabelle `profiles` bei der eigenen Zeile `is_admin` auf `true` gesetzt wird. Das geht nur im Dashboard, nicht aus der App heraus.

## Sicherheit

- Was jemand sehen und ändern darf, entscheidet die Datenbank (Row Level Security, Spaltenrechte, Prüf-Trigger), nicht die App. `supabase/test/` prüft das mit über 50 Fällen, auch in der CI.
- Streng eingestellte Content-Security-Policy und weitere Schutz-Header (`vercel.json`). Ändert sich die Supabase-Adresse, muss sie dort unter `connect-src` angepasst werden.
- Alles, was angezeigt wird, wird maskiert; geladene Stände (auch Backup-Dateien) werden vor der Nutzung bereinigt (`src/lib/sanitize.js`).
- Spam-Bremsen in der Datenbank für Chat, Meldungen, Freundschaftsanfragen und gemeldete Aktionen.
- Keine Tracker, keine externen Schriften. Der geheime `service_role`-Schlüssel gehört nie ins Repo.

## Entwickeln

```bash
npm install
npm run dev        # lokaler Server mit Live-Reload
npm test           # Unit-Tests der Logik
npm run test:db    # Zugriffsregeln gegen lokales Postgres (PGHOST/PGUSER/PGPASSWORD)
npm run test:e2e   # Browser-Tests gegen einen lokalen Supabase-Nachbau (braucht Postgres + Playwright)
npm run build      # fertige App nach dist/
```

Aufbau:

- `index.html` – Gerüst der Seite
- `src/app.js` – Oberfläche und App-Ablauf
- `src/lib/` – Logik: Datum, Berechtigung, Zinsen, Speichern, Bereinigung (`sanitize.js`), Konto und Abgleich (`cloud.js`), Community-Daten (`community.js`), Rechtstexte (`legal.js`)
- `tests/unit/` – Unit-Tests; `tests/e2e/` – Rauchtest und Community-Test mit zwei Personen gegen `fake-supabase.mjs` (bildet Anmeldung und REST-API von Supabase auf einer echten Postgres-Datenbank mit den echten Migrationen nach)
- `public/icons/` – App-Icons (`npm run icons` erzeugt die PNGs aus `icon.svg`)
- `.github/workflows/ci.yml` – testet jeden Push und Pull Request
- `vercel.json` – Vercel veröffentlicht `main` automatisch und baut für jeden Pull Request eine Vorschau

## Datenbank (Supabase)

- `supabase/migrations/` – SQL-Dateien, der Reihe nach im Supabase **SQL Editor** ausführen. Jede kann gefahrlos mehrfach laufen.
- `supabase/daten/` – geprüfte Aktionen und Werbe-Arten zum Einspielen und ein Skript, um eine Aktion für ein Konto zurückzusetzen. Wie neue Angebote eingetragen werden: `docs/ANGEBOTE.md`.
- `supabase/test/` – prüft die Zugriffsregeln gegen ein lokales Postgres (`npm run test:db`).
- `src/lib/config.js` – öffentliche Projekt-URL und Publishable Key.
- `node tests/e2e/cloud.mjs` – Abgleich-Test mit zwei Geräten gegen die echte Datenbank (legt ein Test-Konto an und löscht es wieder).

## Vor dem öffentlichen Start

- Impressum und Datenschutz stehen in `src/lib/legal.js`. Bei Änderungen (Adresse, neue Dienste) dort anpassen und das Datum aktualisieren.
- Für „Passwort vergessen“ an beliebige Adressen braucht Supabase einen eigenen E-Mail-Versand (SMTP, z. B. Resend). Der eingebaute Versand schickt nur an Mitglieder des Supabase-Teams.
