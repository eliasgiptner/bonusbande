/* Häufige Fragen. Nur Aussagen, die sich mit den Quellen unten belegen lassen (Stand: 3. Dezember 2026).
   Wenn sich Gesetz oder Schufa-Score ändern: hier anpassen und FAQ_STAND hochsetzen. */

export const FAQ_STAND = "3. Dezember 2026";

export const FAQ = [
  { g: "Grundlagen" },
  {
    id: "warum",
    q: "Warum zahlen Banken überhaupt Prämien?",
    a: `<p>Banken werben damit Neukunden. Die Prämie ist für sie eine Form von Werbung, ähnlich wie Plakate oder Online-Anzeigen, nur dass das Geld direkt bei dir landet.</p>
<p>Die Bank hofft, dass du bleibst und später mehr nutzt, etwa eine Kreditkarte, ein Depot oder einen Kredit. Deshalb sind die Bedingungen so gebaut, dass du das Konto wirklich benutzt: Geldeingänge, eine Mindestzahl an Zahlungen, eine Mindestlaufzeit. Wer sich daran hält, nimmt einfach ein Angebot an, das die Bank selbst so gemacht hat.</p>`,
  },
  {
    id: "legal",
    q: "Ist das legal?",
    a: `<p><b>Ja.</b> Eine Prämie ist ein offizielles Angebot der Bank. Mehrere Konten bei verschiedenen Banken zu haben, ist erlaubt.</p>
<p>Ein Girokonto darfst du jederzeit kündigen. Die Bank darf dafür keine Gebühr verlangen und höchstens eine Kündigungsfrist von einem Monat vereinbaren (§ 675h BGB).</p>
<p>Was gilt, steht in den <b>Teilnahmebedingungen der Bank</b>. Die Bank legt selbst fest, wer als Neukunde zählt, was du tun musst und wann sie die Prämie zurückfordern darf. Daran musst du dich halten. Ein „Graubereich“ im rechtlichen Sinn ist das nicht: Entweder du erfüllst die Bedingungen oder nicht.</p>`,
  },
  {
    id: "grenzen",
    q: "Wo wird es wirklich problematisch?",
    a: `<ul>
<li><b>Falsche Angaben.</b> Wer bei der Eröffnung lügt, etwa beim Wohnsitz, beim Einkommen oder bei der Frage, ob man schon Kunde war, riskiert, die Prämie zurückzahlen zu müssen. Wer sich so absichtlich eine Prämie erschleicht, kann sich sogar strafbar machen (Betrug, § 263 StGB). Deshalb immer nur wahre Angaben.</li>
<li><b>Geldeingänge, die nicht zählen.</b> Manche Banken schließen Überweisungen von eigenen Konten oder von Privatpersonen ausdrücklich aus (zum Beispiel 1822direkt). Dann bekommst du keine Prämie, wenn du nur Geld hin und her schiebst. Was zählt, steht in den Bedingungen und bei uns unter „Bedingung“.</li>
<li><b>Zu früh gekündigt.</b> Viele Banken verlangen, dass das Konto eine bestimmte Zeit offen bleibt, sonst fordern sie die Prämie zurück. Prämio erinnert dich, ab wann du kündigen kannst.</li>
<li><b>Kontogebühren.</b> Oft ist das Konto nur unter Bedingungen kostenlos, etwa mit einem monatlichen Geldeingang. Fällt das weg, kostet es Gebühren. Schau ins Preisverzeichnis der Bank.</li>
<li><b>Dispo.</b> Wenn das neue Konto einen Dispo hat: nicht ins Minus rutschen. Dispozinsen sind hoch, und nicht bezahlte Schulden können als negativer Eintrag bei der Schufa landen.</li>
</ul>`,
  },
  {
    id: "kuendigung",
    q: "Kann mir die Bank das Konto kündigen?",
    a: `<p>Ja, das kann passieren. Wenn es im Vertrag vereinbart ist, darf die Bank ein Girokonto mit einer Frist von mindestens zwei Monaten kündigen (§ 675h BGB). Einen Grund muss sie dafür in der Regel nicht nennen.</p>
<p>Eine Kündigung durch die Bank ist <b>kein Schufa-Negativeintrag</b> und keine Strafe. Du bekommst dann einfach kein neues Konto mehr bei dieser Bank. Fristlos kündigen darf die Bank nur aus wichtigem Grund, zum Beispiel bei falschen Angaben.</p>`,
  },
  { g: "Schufa" },
  {
    id: "was-schufa",
    q: "Was ist die Schufa überhaupt?",
    a: `<p>Die Schufa ist ein privates Unternehmen, eine sogenannte <b>Auskunftei</b>. Sie sammelt Informationen darüber, wie zuverlässig Menschen ihre Rechnungen und Kredite bezahlen. Laut eigenen Angaben hat sie Daten zu rund 68 Millionen Personen.</p>
<p><b>Woher kommen die Daten?</b> Von rund 10.000 angeschlossenen Unternehmen, etwa Banken, Handyanbietern und Versandhändlern. Diese Firmen melden Daten an die Schufa und dürfen dafür auch Auskünfte bekommen.</p>
<p><b>Wofür ist das gut?</b> Bevor dir jemand Geld leiht oder eine Ware auf Rechnung schickt, will er wissen, ob du wahrscheinlich bezahlst. Dafür berechnet die Schufa den Schufa-Score.</p>
<p><b>Wer passt auf?</b> Die Schufa muss sich an die DSGVO halten und wird vom Hessischen Datenschutzbeauftragten kontrolliert. Welche Daten wie lange gespeichert werden dürfen, ist in festen Regeln festgelegt.</p>`,
  },
  {
    id: "schufa",
    q: "Was erfährt die Schufa, wenn ich ein Konto eröffne?",
    a: `<p>Für ein neues Girokonto oder eine Kreditkarte fragt die Bank meist bei der Schufa nach, ob du zahlungsfähig bist. Das nennt man eine <b>Anfrage</b>. Danach kann die Bank das neue Konto bei der Schufa melden.</p>
<p>Das ist <b>kein negativer Eintrag</b>. Negativ sind nur Zahlungsstörungen, also Rechnungen oder Raten, die du trotz Mahnungen nicht bezahlt hast. Ein neues Konto zeigt nur: Du hast ein Konto eröffnet.</p>`,
  },
  {
    id: "score-basis",
    q: "Wie funktioniert der Schufa-Score?",
    a: `<p>Der Score ist eine Zahl zwischen <b>100 und 999</b>. Je höher, desto besser. Seit März 2026 ist komplett offengelegt, wie er entsteht.</p>
<p>Man kann ihn sich wie ein <b>Punktekonto aus 12 Bereichen</b> vorstellen. In jedem Bereich gibt es Punkte, alle zusammengezählt ergeben deinen Score. Die größten Bereiche:</p>
<div class="fbars">
<div><span>Keine unbezahlten Rechnungen</span><i style="--w:100%"></i><b>264</b></div>
<div><span>Wenige neue Konten und Kreditkarten in 12 Monaten</span><i style="--w:44%"></i><b>117</b></div>
<div><span>Wenige Anfragen von Händlern, Handyanbietern usw.</span><i style="--w:37%"></i><b>99</b></div>
<div><span>Lange an derselben Adresse</span><i style="--w:36%"></i><b>94</b></div>
</div>
<p class="fsm">Höchstpunktzahl je Bereich laut Schufa. Dazu kommen 8 kleinere Bereiche mit zusammen 425 Punkten, etwa das Alter deines ältesten Kontos. Alles zusammen ergibt 999.</p>
<p>Ab 776 Punkten gilt die Bonität als <b>„hervorragend“</b>. Laut Schufa liegen rund 62 % der Menschen in Deutschland in dieser Gruppe.</p>`,
  },
  {
    id: "score",
    q: "Wie stark sinkt mein Score durch ein neues Konto?",
    a: `<p>Es geht um einen der 12 Bereiche: <b>„Neue Konten und Kreditkarten in den letzten 12 Monaten“</b>. Dort gibt es höchstens 117 Punkte. So sieht das aus, wenn du Prämienkonten eröffnest:</p>
<div class="fbars">
<div><span>Kein neues Konto</span><i style="--w:100%"></i><b>117</b></div>
<div><span>1 neues Konto</span><i style="--w:70%"></i><b>82 <em>−35</em></b></div>
<div><span>2 neue Konten</span><i style="--w:38%"></i><b>44 <em>−73</em></b></div>
<div><span>3 oder mehr</span><i style="--w:0%"></i><b>0 <em>−117</em></b></div>
</div>
<p><b>Spartipp:</b> Alle Anfragen innerhalb von 28 Tagen zählen als eins. Eröffnest du zwei Konten in denselben vier Wochen, verlierst du nur einmal Punkte.</p>
<p><b>Beispiel:</b> Wer 900 Punkte hat und drei Prämienkonten im Jahr eröffnet, verliert in diesem Bereich höchstens 117 Punkte und landet bei 783. Das ist immer noch „hervorragend“. Alle anderen Bereiche, zum Beispiel ob du pünktlich zahlst, bleiben davon unberührt.</p>`,
  },
  {
    id: "weg",
    q: "Kommen die Punkte wieder zurück?",
    a: `<p><b>Ja, von selbst.</b> Der Bereich zählt nur die letzten 12 Monate. Ist eine Kontoeröffnung länger als 12 Monate her, zählt sie nicht mehr, und die Punkte sind wieder da. Anfragen löscht die Schufa nach 12 Monaten.</p>
<p><b>Beispiel:</b> Du eröffnest im Januar 2027 ein Konto, danach keins mehr. Ab Januar 2028 hast du in diesem Bereich wieder die vollen 117 Punkte.</p>
<p>Ein gekündigtes Konto ohne Probleme löscht die Schufa laut ihrer Löschfristen-Tabelle, sobald die Bank die Kündigung meldet.</p>
<p><b>Ausnahme: dein ältestes Konto.</b> Ein Bereich ist das „Alter des ältesten Bankvertrags“, zum Beispiel ein Girokonto mit Dispo oder eine Kreditkarte. Je älter, desto mehr Punkte. Kündigst du ausgerechnet diesen Vertrag, fallen die Punkte weg. Behalte also dein Hauptkonto, Prämienkonten kommen und gehen.</p>`,
  },
  {
    id: "kreditkarte",
    q: "Warum sind Aktionen mit Kreditkarte oder Dispo extra markiert?",
    a: `<p>Eine Kreditkarte ist für die Schufa ein Vertrag mit Kreditrisiko. Dafür gibt es einen eigenen Bereich, das <b>„Alter der ältesten Kreditkarte“</b>: Ohne Kreditkarte bekommst du dort 24 Punkte. Mit einer Karte, die jünger als 6 Monate ist, sind es 0 Punkte. Danach steigt der Wert wieder und liegt nach einigen Jahren deutlich über 24.</p>
<p>Hast du schon eine ältere Kreditkarte, ändert eine neue daran nichts, denn es zählt die älteste. Die Anfrage zählt aber wie beim Girokonto.</p>
<p>Ein Dispo ist ein Kreditrahmen. Solange du ihn nicht nutzt, kostet er nichts. Rutschst du ins Minus und zahlst nicht zurück, wird es teuer und kann bei der Schufa negativ auffallen.</p>`,
  },
  {
    id: "wann-nicht",
    q: "Wann sollte ich lieber keine neuen Konten eröffnen?",
    a: `<p>Wenn in den nächsten Monaten etwas ansteht, bei dem deine Bonität geprüft wird, zum Beispiel ein Kredit, eine Baufinanzierung, ein Autoleasing oder eine Wohnungssuche. Dann lieber warten, bis das erledigt ist.</p>
<p>Sonst gilt: Viel wichtiger ist, dass du Rechnungen und Raten immer pünktlich bezahlst. Ohne Zahlungsstörungen gibt es 264 Punkte, mehr als doppelt so viel wie für „keine neuen Konten“.</p>`,
  },
  {
    id: "datenkopie",
    q: "Kann ich nachsehen, was die Schufa über mich speichert?",
    a: `<p>Ja, <b>kostenlos</b>. Nach Art. 15 DSGVO hast du das Recht auf eine Datenkopie. Die Schufa bietet sie auf ihrer Website an (SCHUFA-Datenkopie). Du musst dafür nichts kaufen, auch wenn dort zusätzlich kostenpflichtige Angebote stehen.</p>`,
  },
  { g: "Steuern und Sicherheit" },
  {
    id: "steuern",
    q: "Muss ich Prämien versteuern?",
    a: `<p>Oft nicht. Es kommt auf drei Dinge an:</p>
<ol class="fol">
<li><b>Unter 256 € im Jahr: immer steuerfrei.</b> Prämien für eine Kontoeröffnung gelten meist als „sonstige Einkünfte“ (§ 22 Nr. 3 EStG). Zusammen unter 256 € im Kalenderjahr bleiben sie steuerfrei. Ab 256 € zählt der ganze Betrag, nicht nur der Teil darüber.</li>
<li><b>Dein Einkommen unter dem Grundfreibetrag: keine Steuer.</b> Einkommensteuer fällt erst an, wenn dein zu versteuerndes Einkommen im Jahr über <b>12.348 €</b> liegt (Grundfreibetrag 2026, § 32a EStG). Das zu versteuernde Einkommen ist niedriger als dein Brutto, weil zum Beispiel Werbungskosten und Versicherungsbeiträge abgezogen werden.</li>
<li><b>Angestellt? Bis 410 € meist trotzdem steuerfrei.</b> Bekommst du Lohn, von dem schon Lohnsteuer abgezogen wird, gilt: Betragen deine Nebeneinkünfte (Prämien ab 256 € zählen dazu) zusammen höchstens 410 € im Jahr, werden sie vom Einkommen wieder abgezogen (Härteausgleich, § 46 Abs. 3 EStG). Liegen die Nebeneinkünfte über 410 €, musst du eine Steuererklärung abgeben (§ 46 Abs. 2 Nr. 1 EStG).</li>
</ol>
<p>Prämio zeigt dir, wie nah du an der 256-€-Grenze bist. Prämien, die an eine Geldanlage geknüpft sind (etwa Tagesgeld oder Depot), können steuerlich anders behandelt werden. Im Zweifel hilft eine Steuerberatung oder ein Lohnsteuerhilfeverein.</p>`,
  },
  {
    id: "sicher",
    q: "Ist mein Geld bei den Banken sicher?",
    a: `<p>Guthaben bei Banken in der EU ist gesetzlich bis <b>100.000 Euro pro Person und Bank</b> geschützt (in Deutschland § 8 Einlagensicherungsgesetz). Für Prämienkonten reicht das in aller Regel locker.</p>`,
  },
  {
    id: "praemio",
    q: "Was macht Prämio, und was nicht?",
    a: `<p>Prämio sammelt Aktionen, erinnert dich an Fristen und hilft dir, den Überblick zu behalten. Prämio ist <b>keine Bank, berät nicht</b>.</p>
<p>Die Aktionen werden von der Community gemeldet und vom Prämio-Team geprüft. Es gelten aber immer die Bedingungen auf der Website der Bank. Schau sie dir vor dem Start an.</p>`,
  },
];

export const FAQ_QUELLEN = [
  ["SCHUFA: Die 12 Score-Kriterien", "https://www.schufa.de/newsroom/bonitaet/12-kriterien-alles-neuen-schufa-score/"],
  ["SCHUFA: Bedeutung von Anfragen", "https://www.schufa.de/newsroom/bonitaet/bedeutung-anfragen-neuen-schufa-score/"],
  ["SCHUFA: So berechnet sich die Punktzahl", "https://www.schufa.de/newsroom/bonitaet/punkte-berechnen-schufa-score/"],
  ["SCHUFA: Die fünf Score-Klassen", "https://www.schufa.de/newsroom/bonitaet/fuenf-score-klassen-schufa/"],
  ["SCHUFA: Ihre Daten und Löschfristen", "https://www.schufa.de/scoring-daten/daten-schufa/"],
  ["SCHUFA: Woher hat die SCHUFA die Daten?", "https://www.schufa.de/faq/privatpersonen/daten/woher-hat-die-schufa-die-daten.html"],
  ["SCHUFA: Girokonto oder Kreditkarte wechseln", "https://www.schufa.de/newsroom/bonitaet/wechsel-girokonto-kreditkarte-daten-verloren-gehen/"],
  ["SCHUFA: Kostenlose Datenkopie", "https://www.meineschufa.de/de/datenkopie"],
  ["§ 675h BGB (Kündigung Girokonto)", "https://www.gesetze-im-internet.de/bgb/__675h.html"],
  ["§ 22 EStG (256-Euro-Grenze)", "https://www.gesetze-im-internet.de/estg/__22.html"],
  ["§ 32a EStG (Grundfreibetrag)", "https://www.gesetze-im-internet.de/estg/__32a.html"],
  ["§ 46 EStG (Härteausgleich bis 410 Euro)", "https://www.gesetze-im-internet.de/estg/__46.html"],
  ["§ 263 StGB (Betrug)", "https://www.gesetze-im-internet.de/stgb/__263.html"],
  ["§ 8 EinSiG (Einlagensicherung)", "https://www.gesetze-im-internet.de/einsig/__8.html"],
];
