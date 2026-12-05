# Neue Angebote recherchieren und eintragen

Anleitung für Menschen und für Claude. Ziel: Egal wie eine Bank ihre Aktion gestaltet, sie passt in die App.

## Grundregeln

- Nur aus den **offiziellen Bedingungen der Bank** (Teilnahmebedingungen, Produktseite, Preis- und Leistungsverzeichnis). Vergleichsportale und Deal-Seiten taugen als Hinweis, nicht als Beleg.
- Was nicht in den Bedingungen steht, bleibt **leer** (`null`). Die App kennzeichnet es dann als „geschätzt“ bzw. lässt den Werber es selbst einstellen. Nie raten.
- Quelle (Link) und Abrufdatum als Kommentar in die SQL-Datei schreiben.
- Neue Daten kommen als **neue Datei** in `supabase/daten/` (z. B. `aktionen_2027-01.sql`), die mehrfach laufen kann. Der Projektinhaber führt sie im SQL Editor aus. In `docs/OFFEN.md` eintragen.
- Passt etwas nirgends hinein: in den Freitext der Bedingung (`cond`) schreiben und im Pull Request erwähnen, statt es wegzulassen.

## 1. Die Aktion (Tabelle `offers`)

Vorlage: `supabase/daten/aktionen_2026-12.sql` und `aktionen_fristen.sql`.

| Spalte | Bedeutung |
|---|---|
| `bank`, `amount`, `link` | Bank, Prämie in €, offizielle Seite (https) |
| `cond` | Bedingungen in kurzen, vollständigen Sätzen (max. 500 Zeichen) |
| `steps`, `step_unit` | Zählbare Schritte, z. B. `2`, `Geldeingänge ab 700 €`. `0`, wenn nichts zu zählen ist. Die App lässt erst weiterwischen, wenn alle abgehakt sind. |
| `valid_until` | Letzter Tag der Aktion (Antrag/Eröffnung) |
| `min_age`, `max_age` | Alter (0 = keine Grenze) |
| `lock_months` | Neukunde nur, wer so viele Monate kein Konto dort hatte |
| `ref_limit` | Höchstens so viele Geworbene pro Werber **für diese Aktion** (0 = egal) |
| `cond_months` / `cond_until` | Bedingungen innerhalb von x Monaten nach Eröffnung / bis Datum |
| `payout_months` / `payout_date` | Prämie etwa x Monate nach Eröffnung / an Datum |
| `keep_months` | Konto mindestens so lange behalten |
| `schufa` | `true`, wenn eine Schufa-Anfrage erwähnt wird (z. B. Kreditkarte) |

## 2. Wie man bei der Bank wirbt (Tabelle `bank_info`)

Vorlage: `supabase/daten/werbe_arten.sql`. Gilt für die Bank, nicht für eine einzelne Aktion. Im Admin-Bereich unter „Werbe-Arten der Banken“ geht es auch ohne SQL.

| `ref_kind` | Wann | Beispiel |
|---|---|---|
| `link` | Ein Link oder Code, den beliebig viele nutzen können | |
| `einzeln` | Die Bank erzeugt für jede geworbene Person einen eigenen Link/Code (oft per E-Mail an genau diese Person) | Code muss pro Person angefordert werden |
| `nachtraeglich` | Kein Link. Der Werber meldet die Person nach der Eröffnung selbst (Formular, Filiale) | Postbank „Jetzt Prämie sichern“ |
| `angabe` | Kein Link. Die geworbene Person gibt bei der Eröffnung Angaben des Werbers an (Name, Kundennummer …) | |

- `ref_max`: Höchstzahl Geworbene, `0` = laut Bank unbegrenzt, leer = steht nicht da.
- `ref_period`: `monat`, `quartal`, `jahr` (Kalenderjahr) oder `gesamt`.
- `claim_months`: Frist in Monaten nach der Eröffnung, bis wann gemeldet bzw. der Code eingegeben sein muss.
- `ref_note`: ein Satz für die geworbene Person, z. B. welche Angaben der Werber braucht.
- `source`, `checked_at`: Link zu den Bedingungen und Prüfdatum.

Fehlt eine Bank in `bank_info`, stellt jeder Werber Art und Limit unter Konto → Deine Banken selbst ein, auch wie viele er schon außerhalb der App geworben hat.

## 3. Checkliste beim Recherchieren

Für jede Aktion beantworten (steht es nicht da: leer lassen):

1. Wer gilt als Neukunde (wie viele Monate kein Konto)?
2. Bis wann beantragen bzw. eröffnen?
3. Welche Bedingungen, wie oft, ab welchem Betrag, in welchem Zeitraum? Welche Eingänge zählen nicht?
4. Einwilligungen, App-Login, Zusatzkarte, Kontowechselservice?
5. Wann kommt die Prämie? Wie lange muss das Konto bestehen bleiben?
6. Alter, Wohnsitz, Schufa?
7. Werben: Link, Einzel-Link, nachträglich melden oder Angabe? Limit und Zeitraum? Frist?
