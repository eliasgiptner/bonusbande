# Hinweise für Claude

Prämio ist eine PWA für Bankprämien: Vite, Vanilla JS, Supabase (Postgres mit Row Level Security). Live unter https://komm-zur-bonusbande.vercel.app. Aufbau, Befehle und Sicherheitskonzept stehen in `README.md`: vor der ersten Änderung lesen.

An dem Projekt arbeiten mehrere Personen, jeweils mit eigenem Claude. Diese Regeln gelten für alle.

## Arbeitsweise

- Nie direkt auf `main` pushen. Für jede Aufgabe ein eigener Branch vom aktuellen `main` (`git pull` vorher), dann ein Pull Request. Gemergt wird nur von Menschen, nie von Claude.
- Kleine, abgegrenzte Pull Requests. `src/app.js` ist eine große Datei, an der alle arbeiten: nichts umformatieren, umsortieren oder „aufräumen“, was nicht zur Aufgabe gehört. Sonst entstehen Merge-Konflikte.
- Vor jedem Push die Tests laufen lassen (siehe README): `npm test`, `npm run test:db` und `npm run test:e2e` (die letzten beiden brauchen ein lokales Postgres). Neue Funktionen bekommen Tests in `tests/`. Tests nie abschalten, um grün zu werden.
- Die CI (`.github/workflows/ci.yml`) muss grün sein. Vercel baut für jeden Pull Request eine Vorschau.
- Offene Punkte stehen in `docs/OFFEN.md`. Fragt jemand, was noch offen ist: dort nachsehen, Erledigtes streichen.

## Sicherheit

- Den `service_role`- bzw. Secret-Key von Supabase nie anfragen, nie ins Repo, nie in Code. Im Code steht nur der öffentliche Publishable Key (`src/lib/config.js`).
- Zugriffsrechte entscheidet die Datenbank, nicht die App. Jede neue Tabelle bekommt Row Level Security und passende Regeln, und `supabase/test/` bekommt Fälle dafür.
- Alles, was angezeigt wird, durch `esc()` (bzw. `safe()`, `color()`, `imgSrc()` aus `src/lib/util.js`).
- `tests/e2e/cloud.mjs` läuft gegen die echte Datenbank und legt dort ein Konto an. Nur nach Rücksprache mit dem Projektinhaber starten. Alle anderen Tests laufen lokal.
- Keine persönlichen Daten von Nutzern in externe Anfragen.

## Datenbank

- Änderungen am Schema nur als neue, fortlaufend nummerierte Datei in `supabase/migrations/` (nächste freie Nummer). Bereits vorhandene Migrationen nicht ändern: Sie sind in der echten Datenbank schon gelaufen.
- Jede Migration muss gefahrlos mehrfach laufen können (`if not exists`, `create or replace`, `drop … if exists`).
- Migrationen führt der Projektinhaber von Hand im Supabase SQL Editor aus, immer als **eine** Datei: Jede neue SQL-Datei (Migration oder Daten) in `supabase/ausfuehren.txt` anhängen und `npm run sql` laufen lassen. Das baut `supabase/ausfuehren.sql`; nur diese Datei dem Projektinhaber nennen. Meldet er, dass sie gelaufen ist: die Liste leeren und neu bauen. `npm run test:db` prüft, dass die Datei aktuell ist und zweimal hintereinander läuft. Die App muss auch funktionieren, solange die Migration noch nicht gelaufen ist (siehe z. B. `HAS_FRISTEN` in `src/lib/community.js`).

## Inhalte und Design

- Texte in der App auf Deutsch, in Du-Form, kurz und klar.
- Angaben zu Banken, Prämien, Fristen, Steuern oder Schufa nur, wenn sie sicher belegt sind: offizielle Bedingungen der Bank, sonst die seriösen Quellen aus `docs/ANGEBOTE.md` (mit Quelle und Stand). Lieber „geschätzt“ kennzeichnen oder weglassen als raten.
- Neue Aktionen oder Werbe-Arten recherchieren und eintragen: nach `docs/ANGEBOTE.md`.
- Design im Wise-Stil, aufgeräumt und flach: keine Glas-Flächen, kein Farbschimmer, kaum Schatten. Neutrale graue Karten, kräftige Titel, kleine Animationen bei Erfolgen (bei „Bewegung reduzieren“ aus). Farben nur über die Variablen in `src/styles.css` (hell und dunkel). Grundfarben: hell Weiß mit Grau und Waldgrün als Schrift-Akzent, dunkel fast Schwarz mit Grau; Limette nur auf Hauptknöpfen und für Erfolge. Kein grüner Schleier über allem.
- Keine Beispielzahlen in der App: Beträge, Zinsen und Banken nur aus echten Daten (Pool, gepflegte Zinsen, eigene Eingaben). Fehlen sie, lieber einen Hinweis oder ein Symbol zeigen.
- Die Einführung zeigt auf der Seite „So geht’s“ ein kleines Video einmal durch die App: Fokus mit Kalender und „Weitermachen“, unter Aktionen eine Aktion starten, den Werbelink eines Freundes wählen, Aktionen **nach rechts wischen = nächster Schritt** und **nach links = einen Schritt zurück**, warten (Prämie, Kündigung, wieder Neukunde), dann Community und Konto. Jede Szene wiederholt sich nach einer kurzen Pause. Rechts tippen oder wischen geht eine Szene weiter, links eine zurück (Wischen blättert dort nicht die Seiten). „Weiter“ erscheint erst nach der letzten Szene, auch beim erneuten Ansehen, und nimmt vorher keinen Platz weg. Beim ersten Start zeigt die Einführung dieselbe Schrittanzeige wie die übrige Einrichtung (`obProg`). Oben gibt es kein Zurück und kein Überspringen, die Einführung wird ganz durchgegangen; unten stehen „Zurück“ und „Weiter“ (beim erneuten Ansehen auf der ersten Seite „Schließen“). Ändert sich der Aufbau der Tabs, das Starten oder das Wischen, dieses Video (`INTRO`/`flowDemo` in `src/app.js`) mit anpassen.
