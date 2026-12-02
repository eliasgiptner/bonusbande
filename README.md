# Prämio

Bankprämien planen, Fristen im Blick behalten und mit Freunden gemeinsam mehr rausholen.

**App öffnen:** https://praemio-six.vercel.app/

## Auf dem Handy installieren

- **iPhone (Safari):** Link öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Link öffnen → Menü ⋮ → „App installieren“.

Danach öffnet sich Prämio wie eine normale App und funktioniert auch ohne Internet.

## Stand

- Aktionen, Kalender, Berechtigungs-Check, Zinshopping und Freigrenze laufen komplett auf dem Gerät.
- Mit Konto (E-Mail + Passwort, über Supabase) werden die eigenen Daten zwischen Geräten abgeglichen. Ohne Konto bleiben sie nur auf dem Gerät.
- Unter **Konto → Deine Daten** gibt es zusätzlich Backup und Wiederherstellen.
- Community (Freunde, Ranking, Werbelinks, Chats) und Admin-Bereich sind noch **Beispieldaten**. Sie werden als Nächstes mit Supabase echt.

## Entwickeln

```bash
npm install
npm run dev        # lokaler Server mit Live-Reload
npm test           # Unit-Tests der Rechenlogik
npm run build      # fertige App nach dist/
npm run test:e2e   # Browser-Rauchtest gegen dist/ (braucht Playwright)
```

Aufbau:

- `index.html` – Gerüst der Seite
- `src/app.js` – Oberfläche und App-Ablauf
- `src/lib/` – reine Logik (Datum, Berechtigung, Zinsen, Speichern), mit Tests in `tests/unit/`
- `public/icons/` – App-Icons (`npm run icons` erzeugt die PNGs aus `icon.svg`)
- `.github/workflows/ci.yml` – testet jeden Push und Pull Request
- `vercel.json` – Vercel veröffentlicht `main` automatisch und baut für jeden Pull Request eine Vorschau

## Datenbank (Supabase)

- `supabase/migrations/` – SQL-Dateien, der Reihe nach im Supabase **SQL Editor** ausführen. Jede kann gefahrlos mehrfach laufen.
- `supabase/test/` – prüft die Zugriffsregeln gegen ein lokales Postgres.
- `src/lib/config.js` – öffentliche Projekt-URL und Publishable Key. Der geheime `service_role`-Schlüssel gehört nie ins Repo.
- `node tests/e2e/cloud.mjs` – Abgleich-Test mit zwei Geräten gegen die echte Datenbank (legt ein Test-Konto an und löscht es wieder).
