# Bonusbande

Bankprämien planen, Fristen im Blick behalten und mit Freunden gemeinsam mehr rausholen.

**App öffnen:** https://eliasgiptner.github.io/bonusbande/

## Auf dem Handy installieren

- **iPhone (Safari):** Link öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android (Chrome):** Link öffnen → Menü ⋮ → „App installieren“.

Danach öffnet sich Bonusbande wie eine normale App und funktioniert auch ohne Internet.

## Stand

- Aktionen, Kalender, Berechtigungs-Check, Zinshopping und Freigrenze laufen komplett auf dem Gerät.
- Die Daten liegen im Browser des Geräts. Unter **Konto → Deine Daten** gibt es Backup und Wiederherstellen.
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
- `.github/workflows/deploy.yml` – testet bei jedem Push und veröffentlicht `main` auf GitHub Pages
