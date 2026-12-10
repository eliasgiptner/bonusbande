# Neue Angebote recherchieren und eintragen

Anleitung für Menschen und für Claude. Ziel: Egal wie eine Bank ihre Aktion gestaltet, sie passt in die App.

## Grundregeln

- Erste Wahl sind die **offiziellen Bedingungen der Bank** (Teilnahmebedingungen, Produktseite, Preis- und Leistungsverzeichnis). Lässt sich die Bank-Seite nicht abrufen, gelten die **seriösen Quellen** aus dem nächsten Abschnitt.
- Was nicht in den Bedingungen steht, bleibt **leer** (`null`). Die App kennzeichnet es dann als „geschätzt“ bzw. lässt den Werber es selbst einstellen. Nie raten.
- Quelle (Link) und Abrufdatum als Kommentar in die SQL-Datei schreiben.
- Neue Daten kommen als **neue Datei** in `supabase/daten/` (z. B. `aktionen_2027-01.sql`), die mehrfach laufen kann. Der Projektinhaber führt sie im SQL Editor aus. In `docs/OFFEN.md` eintragen.
- Passt etwas nirgends hinein: in den Freitext der Bedingung (`cond`) schreiben und im Pull Request erwähnen, statt es wegzulassen.

## Quellen

So gehst du vor, Stufe für Stufe:

1. **Bank:** Teilnahmebedingungen, Produktseite oder Preis- und Leistungsverzeichnis (PDFs lassen sich mit `pdftotext` lesen). Wenn erreichbar, immer zuerst.
2. **Seriöse Quellen**, wenn die Bank-Seite nicht abrufbar ist (z. B. ING und Consorsbank blocken automatische Abrufe) oder Angaben fehlen:
   - [Finanztip](https://www.finanztip.de): gemeinnützig getragen, unabhängig
   - [Finanzfluss](https://www.finanzfluss.de)
   - [Biallo](https://www.biallo.de): spezialisiert auf Konditionen, aktuelle News zu Prämien
   - [Stiftung Warentest](https://www.test.de): Kontovergleiche, teils hinter Bezahlschranke
   - [Verbraucherzentrale](https://www.verbraucherzentrale.de): allgemeine Regeln, z. B. zu Gebühren

   Bedingungen dafür: Der Artikel nennt einen Stand, der zum Aktionszeitraum passt (nicht älter als die Aktion). Am besten bestätigen **zwei** dieser Quellen dieselbe Angabe. Widersprechen sie sich oder der Bank, gilt die Bank, sonst bleibt die Angabe leer. Im SQL-Kommentar steht „laut Finanztip, Stand …“ mit Link, und im Pull Request steht, welche Angaben nicht von der Bank selbst stammen.
3. **Nur Hinweise, kein Beleg:** Deal- und Vergleichsseiten wie [mydealz](https://www.mydealz.de), [konto.org](https://www.konto.org), [mobiflip](https://www.mobiflip.de), [Check24](https://www.check24.de) und [Verivox](https://www.verivox.de) und [mystipendium](https://www.mystipendium.de/geld/girokonto-praemie) (Vergleichsportal mit Partnerlinks; zählt Werbeprämien in die „Prämie“ mit ein, z. B. „1.760 €“). Gut, um **neue Aktionen zu finden**, danach Stufe 1 oder 2 prüfen.

   **Ausnahme (Entscheidung des Projektinhabers, 05.12.2026):** Ist die Seite der Bank nicht abrufbar und gibt es keine Quelle aus Stufe 2, reicht es, wenn **mehrere unabhängige, aktuelle Seiten** (auch aus Stufe 3) **dasselbe** angeben. Aktuell heißt: Stand oder Gültigkeit passt zum Aktionszeitraum. Eingetragen wird nur, worin sie übereinstimmen. Widersprechen sie sich bei einer Angabe, bleibt diese leer, und widersprechen sie sich beim Kern (Betrag, Bedingung, Neukunden-Regel), kommt die Aktion nicht in die App. In `cond` steht dann „Angaben laut …, von der Bank nicht abrufbar“, `source` zeigt auf eine der Seiten, und der SQL-Kommentar nennt alle. Achtung: Prämien, die es nur über ein Vergleichsportal gibt, sind keine Bankprämie und kommen nicht in die App (oder nur mit klarem Hinweis in `cond`).

Nie aus dem Gedächtnis eintragen. Das Abrufdatum steht immer dabei.

Technik (für Claude): Die erlaubten Seiten stehen in den Netzwerk-Einstellungen der Cloud-Umgebung „bonusbande“. Kommt WebFetch nicht durch, die Seite mit `curl` laden und den Text herausziehen (PDFs mit `pdftotext`). Blockt eine Bank automatische Abrufe (403), das nicht umgehen, sondern Stufe 2 nehmen.

## 1. Die Aktion (Tabelle `offers`)

Vorlage: `supabase/daten/aktionen_2026-12.sql` und `aktionen_fristen.sql`.

| Spalte | Bedeutung |
|---|---|
| `bank`, `amount`, `link` | Bank, Prämie in €, offizielle Seite (https) |
| `cond` | Bedingungen in kurzen, vollständigen Sätzen (max. 500 Zeichen) |
| `steps`, `step_unit` | Alte Form der Bedingungen (nur ein Zähler). Bei neuen Aktionen `0` lassen und stattdessen `parts` füllen (Abschnitt 2). |
| `parts` | Bedingungs-Bausteine, siehe Abschnitt 2 |
| `fee` | Kontoführung in € pro Monat, wenn keine Bedingung fürs kostenlose Konto erfüllt ist (`0` = immer kostenlos). Quelle: Preis- und Leistungsverzeichnis |
| `free_in` | Kostenlos ab so viel € Geldeingang pro Monat |
| `free_age`, `free_edu` | Kostenlos unter so vielen Jahren; `free_edu = true`, wenn das nur in Schule, Ausbildung oder Studium gilt |
| `fee_note` | Weitere Wege zum kostenlosen Konto oder Einschränkungen (max. 300 Zeichen), z. B. „oder 3 Zahlungen mit Apple Pay“, „gilt für Giro pur“ |
| `valid_until` | Letzter Tag der Aktion (Antrag/Eröffnung) |
| `min_age`, `max_age` | Alter (0 = keine Grenze) |
| `lock_months` | Neukunde nur, wer so viele Monate kein Konto dort hatte |
| `lock_never` | `true`: nur wer **noch nie** Kunde war (dann gilt `lock_months` nicht) |
| `lock_scope` | Was für die Sperre zählt: `konto` = nur ein früheres Girokonto, `alle` = jedes Produkt (auch Depot, Tagesgeld, Karte). Leer = steht nicht da (die App zählt dann vorsichtshalber alles) |
| `lock_banks` | Weitere Banken, deren Kunden ausgeschlossen sind, Komma-Liste |
| `lock_group` | `true`: Kunden der anderen Banken derselben Gruppe sind ausgeschlossen (z. B. comdirect bei der Commerzbank), `false`: laut Bedingungen nicht, leer: steht nicht da (die App zeigt dann „Bitte prüfen“). Die Gruppen stehen in `src/lib/banks.js` (`GRUPPEN`), nur mit Beleg aus dem Impressum der Bank. |
| `resident_de` | `true`, wenn Wohnsitz bzw. Steuerpflicht in Deutschland verlangt wird |
| `product` | Für welches Konto die Aktion gilt, z. B. „Giro pur, Giro plus (nicht Basiskonto)“ |
| `ref_limit` | Höchstens so viele Geworbene pro Werber **für diese Aktion** (0 = egal) |
| `cond_months` / `cond_until` | Bedingungen innerhalb von x Monaten nach Eröffnung / bis Datum |
| `payout_months` / `payout_date` | Prämie etwa x Monate nach Eröffnung / an Datum |
| `keep_months` | Konto mindestens so lange behalten |
| `schufa` | `true`, wenn eine Schufa-Anfrage erwähnt wird (z. B. Kreditkarte) |
| `payout_kind`, `payout_note` | Art der Prämie: `geld`, `gutschein`, `punkte`, `zins`, `sache`, dazu z. B. „Amazon-Gutschein“. `amount` ist immer der Wert in Euro |
| `promo_code` | Aktionscode, der beim Antrag eingegeben werden muss (ohne Leerzeichen) |
| `open_via`, `ident` | Nur dieser Weg zählt: `online`/`filiale`; `video`/`post`/`eid` |
| `ref_combo` | `false`: nicht mit Kunden werben Kunden kombinierbar (die App warnt bei der Werber-Wahl), `true`: ausdrücklich kombinierbar, leer = steht nicht da |
| `ref_bonus` | Werber-Prämie in € (was bekommt, wer jemanden wirbt). Leer = steht nicht da |
| `ref_when` | Wann die Werber-Prämie fällig wird: `eroeffnung` (geworbene Person hat eröffnet), `bedingungen` (hat ihre Bedingungen erfüllt), `praemie` (hat ihre Prämie bekommen) |
| `ref_parts` | Nur Bausteine, die die geworbene Person **zusätzlich** zu ihren eigenen erfüllen muss, damit der Werber seine Prämie bekommt. Decken ihre eigenen Bedingungen das schon ab: leer lassen |
| `ref_days` | So viele Tage nach `ref_when` (und `ref_parts`) zahlt die Bank die Werber-Prämie. Die App fragt den Werber einen Tag danach, ob sie da ist (bis zu dreimal, alle drei Tage). Nur aus den Bedingungen, sonst leer |
| `source`, `checked_at` | Quelle (https) und Prüfdatum der Aktion, wird in der App angezeigt |

## 2. Bedingungs-Bausteine (Spalte `offers.parts`)

Vorlage: `supabase/daten/bedingungen_2026-12.sql`. Jede Bedingung der Aktion wird ein Baustein, den man in der App einzeln abhakt bzw. hochzählt. Erst wenn alle Pflicht-Bausteine erfüllt sind, lässt die App weiterwischen. Höchstens 12 Bausteine, im Admin-Bereich auch per Formular.

| `t` (Typ) | Bedeutung | Zähler? |
|---|---|---|
| `geld` | Geldeingang (Gehalt usw.) | ja |
| `karte` | Kartenzahlung | ja |
| `lastschrift` | Lastschrift | ja |
| `ueberweisung` | Ausgehende Überweisung | ja |
| `trans` | Transaktion beliebiger Art | ja |
| `sparplan` | Sparplan-Ausführung | ja |
| `trade` | Wertpapier-Kauf/Trade | ja |
| `wechsel` | Kontowechselservice / umgezogene Zahlungen | ja |
| `guthaben` | Guthaben bzw. Depotvolumen halten | Haken |
| `login` | Login in App/Online-Banking | Haken |
| `einw` | Einwilligung (Werbung, Tipps …) | Haken |
| `karte_ant` | Karte beantragen/aktivieren | Haken |
| `sonst` | Alles andere, Text in `txt` ist Pflicht | Haken |

Felder je Baustein (alle außer `t` optional):

| Feld | Bedeutung |
|---|---|
| `n` | Anzahl (bei Zählern), z. B. `3` Kartenzahlungen |
| `min` | Mindestbetrag in € je Vorgang (bei `guthaben`: Mindest-Guthaben) |
| `sum` | Summe in €: mit `mon` je Monat, sonst insgesamt (z. B. Kartenumsatz 500 €: `{"t":"karte","n":1,"sum":500}`) |
| `fremd` | `true`: nicht von eigenen Konten (keine Eigenüberweisungen) |
| `mon` | `true`: `n` zählt Monate, also „in `n` Monaten je einmal“. Geht auch bei Haken-Typen, z. B. jeden Monat einloggen: `{"t":"login","n":3,"mon":true}` |
| `je` | Nur mit `mon`: so viele Vorgänge pro Monat, z. B. 5 Transaktionen je Monat |
| `folge` | `true`: die Monate müssen aufeinander folgen |
| `ab_m`, `bis_m` | Zeitraum in Monaten ab Eröffnung, z. B. `bis_m: 3` = innerhalb von 3 Monaten |
| `bis` | Festes Datum `JJJJ-MM-TT`. Stehen `bis_m` und `bis` da, gilt das frühere. |
| `txt` | Kurzer Hinweis (max. 200 Zeichen), z. B. was nicht zählt |
| `opt` | `true`: freiwillig, z. B. für eine Zusatzprämie; zählt nicht fürs Weiterwischen |
| `amt` | Teilprämie in €, die es für diesen Baustein gibt (meist zusammen mit `opt`) |

Ungewöhnliche Bedingungen: erst einen passenden Typ mit `txt` versuchen, sonst `sonst` mit einem klaren Satz. Gibt es Stufen (mehr Prämie für mehr Umsatz), die Grundbedingung als Pflicht und die Stufen als `opt` mit `amt` eintragen. Die Datenbank prüft jeden Baustein (`offer_parts_ok` in `0009_bedingungen.sql`).

## 3. Wie man bei der Bank wirbt (Tabelle `bank_info`)

Vorlage: `supabase/daten/werbe_arten.sql`. Gilt für die Bank, nicht für eine einzelne Aktion. Im Admin-Bereich unter „Werbe-Arten der Banken“ geht es auch ohne SQL.

| `ref_kind` | Wann | Beispiel |
|---|---|---|
| `link` | Ein Link oder Code, den beliebig viele nutzen können | |
| `einzeln` | Die Bank erzeugt für jede geworbene Person einen eigenen Link/Code (oft per E-Mail an genau diese Person) | Code muss pro Person angefordert werden |
| `nachtraeglich` | Kein Link. Der Werber meldet die Person nach der Eröffnung selbst (Formular, Filiale) | Postbank „Jetzt Prämie sichern“ |
| `angabe` | Kein Link. Die geworbene Person gibt bei der Eröffnung Angaben des Werbers an (Name, Kundennummer …) | |

- `ref_code` (ab Migration 0021): `true` = die Bank wirbt mit einem **Code**, `false` = mit einem **Link**, leer = steht nicht fest. Zusammen mit `ref_kind` ergibt das „Link für alle“, „Code für alle“, „Eigener Link je Person“ oder „Eigener Code je Person“.
- Art und `ref_code` nur eintragen, wenn die Bedingungen klar sagen, ob es ein Link oder Code ist und ob er für alle oder je Person gilt. Sonst leer lassen, dann wählt der Werber selbst.
- `ref_max`: Höchstzahl Geworbene, `0` = laut Bank unbegrenzt, leer = steht nicht da.
- `ref_period`: `monat`, `quartal`, `jahr` (Kalenderjahr) oder `gesamt`.
- `claim_months`: Frist in Monaten nach der Eröffnung, bis wann gemeldet bzw. der Code eingegeben sein muss.
- `ref_note`: ein Satz für die geworbene Person, z. B. welche Angaben der Werber braucht.
- `source`, `checked_at`: Link zu den Bedingungen und Prüfdatum.
- `cancel_url`: offizielle Seite der Bank, auf der steht, wie man das Konto kündigt (oder das Formular dafür). Die App zeigt sie bei „Bis zur Kündigungsmöglichkeit warten“. Gibt es keine eigene Seite, leer lassen. Vorlage: `supabase/daten/kuendigen_2026-12.sql`.

**Bei jeder neuen Aktion** prüfen, ob die Bank schon in `bank_info` steht und ob Art, Limit und Zeitraum noch stimmen. Fehlt sie: nachrecherchieren (offizielle Werbe-Bedingungen der Bank) und als neue Datei in `supabase/daten/` eintragen (Beispiel: `werbe_arten_2026-12b.sql`, mit Zitat und Quelle im Kommentar). Die App füllt diese Werte auf der Werben-Seite vor und markiert sie mit einem kleinen Funkeln; der Werber kann sie jederzeit ändern, dann gilt seine Angabe. Steht ein Limit nur in der Einladung selbst (z. B. Revolut), `ref_max` leer lassen.

Fehlt eine Bank in `bank_info`, stellt jeder Werber Art und Limit unter Konto → Deine Banken selbst ein, auch wie viele er schon außerhalb der App geworben hat.

## 4. Checkliste beim Recherchieren

Für jede Aktion beantworten (steht es nicht da: leer lassen):

0. Läuft die Aktion noch (Enddatum), und gibt es neue? Suche: Biallo-News, mydealz, konto.org, dann Stufe 1/2 prüfen.
1. Wer gilt als Neukunde (noch nie, oder wie viele Monate kein Konto)? Zählt nur ein Girokonto oder jedes Produkt? Sind Kunden von Schwesterbanken ausgeschlossen? Wohnsitz in Deutschland? Für welches Konto gilt die Aktion?
2. Bis wann beantragen bzw. eröffnen?
3. Welche Bedingungen, wie oft, ab welchem Betrag, in welchem Zeitraum? Welche Eingänge zählen nicht?
4. Einwilligungen, App-Login, Zusatzkarte, Kontowechselservice?
5. Wann kommt die Prämie? Wie lange muss das Konto bestehen bleiben?
6. Wann ist das Konto kostenlos (Geldeingang, Alter, sonstiges), was kostet es sonst? Gilt die Aktion für mehrere Kontomodelle: das günstigste nehmen und die anderen in `fee_note` nennen.
7. Alter, Wohnsitz, Schufa?
8. Werben: Link, Einzel-Link, nachträglich melden oder Angabe? Limit und Zeitraum? Frist?
9. Aktionscode? Nur online oder nur mit bestimmter Legitimation? Mit Kunden werben Kunden kombinierbar? Geld, Gutschein oder Punkte?
