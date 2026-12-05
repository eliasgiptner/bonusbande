# Community einschalten (einmalig, ca. 10 Minuten)

Reihenfolge ist wichtig: erst die Datenbank, dann den Pull Request mergen.

## 1. Datenbank erweitern

1. Supabase öffnen → dein Projekt → links **SQL Editor** → **New query**.
2. **Wichtig:** Automatische Übersetzung im Browser für diese Seite **aus**schalten (sonst übersetzt Chrome den SQL-Code und er funktioniert nicht).
3. Auf GitHub die Datei `supabase/migrations/0002_community.sql` öffnen (im Branch `community-echt`), oben rechts auf **Raw** bzw. das Kopieren-Symbol klicken, alles kopieren.
4. In den SQL Editor einfügen → **Run**.
5. Falls Supabase vor einer „destructive operation“ warnt: bestätigen. Das Skript löscht nur seine eigenen Regeln, um sie neu anzulegen. Es kann gefahrlos mehrfach laufen.
6. Unten sollte „Success. No rows returned“ stehen.

## 2. Dich selbst zum Admin machen

1. In der App einmal mit deinem Konto anmelden (falls noch nicht geschehen).
2. Supabase → **Table Editor** → Tabelle **profiles**.
3. In deiner Zeile (dein Vor- und Nachname) bei **is_admin** auf `false` doppelklicken → `true` wählen → speichern.
4. App neu laden. Unter **Konto → Mehr** gibt es jetzt den **Admin-Bereich**.

Nur über das Dashboard kann jemand Admin werden. Aus der App heraus geht das nicht, das prüft die Datenbank.

## 3. Pull Request mergen

GitHub → Pull Request „Community echt …“ → **Merge pull request** → **Confirm merge**. Vercel veröffentlicht die neue Version nach etwa einer Minute. In der App erscheint dann „Neue Version verfügbar. Aktualisieren“.

## 4. Erste Inhalte

- **Erste Aktionen auf einmal:** Inhalt von `supabase/daten/aktionen_2026-12.sql` im SQL Editor ausführen (wie in Schritt 1). Das legt fünf geprüfte Aktionen an (Stand 03.12.2026), alle aus den offiziellen Bedingungen der Banken.
- **Noch mehr Aktionen und Werbeprämien:** danach `supabase/daten/aktionen_2026-12b.sql` genauso ausführen (Commerzbank, Consorsbank, DKB-Kreditkarte sowie die Werbeprämien von ING, 1822direkt und Deutsche Bank).
- **Kurz:** Alles, was noch offen ist, steckt immer in **einer** Datei: `supabase/ausfuehren.sql` komplett einfügen und ausführen. Die Punkte unten erklären, was die einzelnen Teile tun.
- **Hilfe-Chat „Anderes Thema“:** `supabase/migrations/0003_chat_anderes_thema.sql` einmal im SQL Editor ausführen.
- **Fristen der Aktionen:** erst `supabase/migrations/0006_fristen.sql`, dann `supabase/daten/aktionen_fristen.sql` ausführen. Danach kennt die App für jede Aktion, wie lange man Zeit für die Bedingungen hat, wann die Prämie kommt und ab wann man kündigen kann.
- **Werbelinks je Bank:** `supabase/migrations/0007_bank_werbelinks.sql` ausführen. Danach kann jede Person unter Konto → Deine Banken pro Bank einen Werbelink hinterlegen. Freunde sehen ihn im Profil und bei jeder Aktion dieser Bank in der Werber-Auswahl.
- **Werbe-Arten:** danach `supabase/migrations/0008_werbe_arten.sql` und `supabase/daten/werbe_arten.sql` ausführen (in dieser Reihenfolge, nach 0007). Dann kennt die App Banken ohne Link (z. B. Postbank: der Werber meldet nachträglich), Einzel-Links je Person und Limits wie „10 pro Jahr“. Weitere Banken trägst du im Admin-Bereich unter **Werbe-Arten der Banken** ein.
- **Bedingungs-Bausteine:** danach `supabase/migrations/0009_bedingungen.sql` und `supabase/daten/bedingungen_2026-12.sql` ausführen. Dann hakt man jede Bedingung einer Aktion einzeln ab (z. B. „2 Geldeingänge ab 700 €“ und „Login in die App“). Neue Aktionen bekommen ihre Bausteine im Formular „Aktion vorschlagen“ bzw. „Aktion bearbeiten“.
- **Kontoführung:** danach `supabase/migrations/0010_kontofuehrung.sql` und `supabase/daten/kontofuehrung_2026-12.sql` ausführen. Dann steht bei jeder Aktion, wann das Konto kostenlos ist (Mindestgeldeingang, Alter, weitere Wege) und was es sonst kostet.
- **Eine durchgeklickte Aktion zurücksetzen:** `supabase/daten/aktion_zuruecksetzen.sql` (E-Mail des Kontos eintragen).
- **Weitere Aktionen:** In der App unten auf **Aktionen → +** → **Prämienaktion melden**. Als Admin geht sie sofort live. Andere Nutzer melden Aktionen, du gibst sie im Admin-Bereich frei.
- **Zinsen:** Admin-Bereich → ganz unten **Zins eintragen**.
- **Freunde:** Konto → **Leute, denen ich folge** → **Freunde zu Prämio einladen**.

## 5. Empfohlen (Supabase → Authentication)

- **URL Configuration:** *Site URL* auf `https://komm-zur-bonusbande.vercel.app` setzen und unter *Redirect URLs* `https://komm-zur-bonusbande.vercel.app/**` hinzufügen. Sonst führt der Link in der „Passwort vergessen“-Mail ins Leere.
- **Sign In / Providers → Email:** *Minimum password length* auf `8` setzen (die App verlangt 8, so prüft es auch der Server).
- **Emails / SMTP:** Der eingebaute Mailversand von Supabase schickt nur an Mitglieder deines Supabase-Teams. Damit „Passwort vergessen“ für alle funktioniert, einen eigenen Versand einrichten (z. B. kostenlos über Resend).

## 6. Vor dem öffentlichen Start

- Impressum und Datenschutz sind ausgefüllt (`src/lib/legal.js`). Der Auftragsverarbeitungsvertrag mit Supabase gilt automatisch als Teil der Nutzungsbedingungen, dafür ist nichts zu unterschreiben.
- Eigenen E-Mail-Versand (SMTP) einrichten, damit „Passwort vergessen“ bei allen ankommt (siehe Abschnitt 5).

## 7. Update Dezember: Namen nur einmal und Push-Benachrichtigungen

Alles im **SQL Editor** wie in Schritt 1 (Übersetzung aus, kopieren, **Run**). Jedes Skript kann gefahrlos mehrfach laufen.

1. **Namen nur einmal:** `supabase/migrations/0004_namen_eindeutig.sql` ausführen. Ab dann lehnt die Datenbank einen Namen ab, den es schon gibt (Groß-/Kleinschreibung und Leerzeichen egal). Schon vorhandene doppelte Namen bleiben bestehen.
2. **Push, Datenbank:** `supabase/migrations/0005_push.sql` ausführen.
3. **Push, Erweiterungen:** Supabase → **Database → Extensions** → **pg_cron** und **pg_net** suchen und einschalten.
4. **Push, Edge Function veröffentlichen.** Das geht über die Supabase-Kommandozeile auf einem Computer mit Node.js, im Ordner des Repos:

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase functions deploy push --project-ref hykncuqwyactxyailrbi --no-verify-jwt
   ```

   Unter Windows in PowerShell `npx.cmd` statt `npx` schreiben (sonst blockiert Windows den Aufruf). Mit `--use-api` am Ende braucht man kein Docker.

   `--no-verify-jwt` ist richtig so: Die Function wird nicht von Nutzern aufgerufen, sondern von der Datenbank mit einem eigenen, zufälligen Kennwort. Ohne dieses Kennwort tut sie nichts. Einen geheimen Schlüssel (service_role) braucht sie nicht, und du musst nirgends einen eintragen.
5. **Push, Zeitplan:** `supabase/daten/push_zeitplan.sql` ausführen. Unten sollten zwei Zeilen erscheinen: `praemio-push-senden` und `praemio-push-fristen`.
6. **Prüfen:** Nach ein bis zwei Minuten steht in **Table Editor → push_config** bei *public_key* ein langer Text. Die Function hat dann ihre Schlüssel selbst erzeugt.
7. **Am Handy einschalten:** App → **Konto → Profil und Einstellungen → Benachrichtigungen**. Auf dem **iPhone** geht das nur, wenn Prämio zum Home-Bildschirm hinzugefügt ist (Safari → Teilen → „Zum Home-Bildschirm“) und von dort geöffnet wird (ab iOS 16.4).

Was verschickt wird:

- Freundschaftsanfrage bekommen, Anfrage angenommen
- Neue Antwort in einem Hilfe-Chat, in dem du schon geschrieben hast (höchstens eine pro Chat und Stunde; im Freundeskreis nur von Freunden)
- Fristen, jeden Morgen um 8 Uhr (Sommerzeit 9 Uhr): einen Tag vorher und am letzten Tag zum Eröffnen und für die Bedingungen, am Tag der erwarteten Prämie und am Tag, ab dem du kündigen kannst

Die Fristen kommen aus den Aktionen in deinem Konto. Ohne Konto, also nur auf dem Gerät gespeichert, gibt es keine Benachrichtigungen.
