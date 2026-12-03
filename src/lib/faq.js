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
    id: "schufa",
    q: "Was erfährt die Schufa, wenn ich ein Konto eröffne?",
    a: `<p>Für ein neues Girokonto oder eine Kreditkarte fragt die Bank meist bei der Schufa an, ob du zahlungsfähig bist. Der Vertrag kann dort anschließend als Konto gespeichert werden.</p>
<p>Das ist <b>kein negativer Eintrag</b>. Negativ sind Zahlungsstörungen, also Rechnungen oder Raten, die du trotz Mahnung nicht bezahlt hast. Ein neues Konto zeigt nur: Du hast ein Konto eröffnet.</p>`,
  },
  {
    id: "score",
    q: "Wie stark sinkt mein Schufa-Score durch ein neues Konto?",
    a: `<p>Seit März 2026 gibt es einen neuen Schufa-Score von 100 bis 999 Punkten. Er setzt sich aus 12 Kriterien zusammen, und die Schufa veröffentlicht, wie viele Punkte es jeweils gibt.</p>
<p>Für Prämien wichtig ist das Kriterium <b>„Anfragen und Abschlüsse für Girokonten und Kreditkarten in den letzten 12 Monaten“</b>:</p>
<table class="ft"><tr><td>keine</td><td>117 Punkte</td></tr><tr><td>eine</td><td>82 Punkte</td></tr><tr><td>zwei</td><td>44 Punkte</td></tr><tr><td>mehr als zwei</td><td>0 Punkte</td></tr></table>
<p><b>Mehrere Anfragen und Abschlüsse innerhalb von 28 Tagen zählen nur einmal.</b> Die 28 Tage beginnen mit der ersten Anfrage. Wer zwei Konten in denselben vier Wochen eröffnet, verliert also nicht doppelt.</p>
<p>Im schlimmsten Fall kostet dich dieses Kriterium also 117 von 999 Punkten. Alle anderen Kriterien, etwa ob du immer pünktlich zahlst, bleiben davon unberührt.</p>`,
  },
  {
    id: "kreditkarte",
    q: "Warum sind Aktionen mit Kreditkarte oder Dispo extra markiert?",
    a: `<p>Eine Kreditkarte ist für die Schufa ein Vertrag mit Kreditrisiko. Dafür gibt es ein eigenes Kriterium, <b>„Alter der ältesten Kreditkarte“</b>: Ohne Kreditkarte bekommst du 24 Punkte, mit einer Karte, die jünger als 6 Monate ist, 0 Punkte. Danach steigt der Wert wieder und übertrifft mit den Jahren die 24 Punkte.</p>
<p>Hast du schon eine ältere Kreditkarte, ändert eine neue an diesem Kriterium nichts, denn es zählt die älteste. Die Anfrage zählt aber wie beim Girokonto.</p>
<p>Ein Dispo ist ein Kreditrahmen. Nutzt du ihn nicht, entstehen keine Kosten. Rutschst du ins Minus und zahlst nicht zurück, wird es teuer und kann bei der Schufa negativ auffallen.</p>`,
  },
  {
    id: "weg",
    q: "Geht das wieder weg?",
    a: `<p><b>Ja.</b> Das Kriterium zu Anfragen und Abschlüssen zählt nur die <b>letzten 12 Monate</b>. Ist eine Kontoeröffnung länger her, zählt sie dort nicht mehr.</p>
<p>Gekündigte Girokonten und Kreditkarten darf die Schufa seit Mai 2024 noch bis zu drei Jahre nach der Kündigung speichern. Erledigte Kredite ohne Zahlungsausfälle bleiben taggenau drei Jahre nach der Erledigung gespeichert.</p>
<p><b>Tipp:</b> Behalte dein ältestes Konto. Ein Kriterium ist das „Alter des ältesten Bankvertrags“. Je länger das zurückliegt, desto besser. Prämienkonten kommen und gehen, das Hauptkonto bleibt.</p>`,
  },
  {
    id: "wann-nicht",
    q: "Wann sollte ich lieber keine neuen Konten eröffnen?",
    a: `<p>Wenn in den nächsten Monaten etwas ansteht, bei dem deine Bonität geprüft wird, zum Beispiel ein Kredit, eine Baufinanzierung, ein Autoleasing oder eine Wohnungssuche. Dann lieber warten, bis das erledigt ist.</p>
<p>Sonst gilt: Ein paar Konten im Jahr sind für die meisten Menschen kein Problem. Viel wichtiger ist, dass du Rechnungen und Raten immer pünktlich bezahlst: Ohne Zahlungsstörungen gibt es 264 Punkte, mehr als doppelt so viel wie für „keine neuen Konten“.</p>`,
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
    a: `<p>Prämien für eine Kontoeröffnung gelten meist als sonstige Einkünfte nach § 22 Nr. 3 EStG. Sie sind <b>steuerfrei, wenn sie im Kalenderjahr zusammen weniger als 256 Euro betragen</b>.</p>
<p>Wichtig: Das ist eine <b>Freigrenze</b>, kein Freibetrag. Kommst du auf 256 Euro oder mehr, ist der ganze Betrag steuerpflichtig, nicht nur der Teil darüber. Prämio zeigt dir, wie nah du an der Grenze bist.</p>
<p>Prämien, die an eine Geldanlage geknüpft sind, etwa an Tagesgeld oder ein Depot, können steuerlich anders behandelt werden. Im Zweifel hilft eine Steuerberatung oder ein Lohnsteuerhilfeverein.</p>`,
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
  ["SCHUFA: Girokonto oder Kreditkarte wechseln", "https://www.schufa.de/newsroom/bonitaet/wechsel-girokonto-kreditkarte-daten-verloren-gehen/"],
  ["SCHUFA: Häufige Fragen", "https://www.schufa.de/faq/"],
  ["SCHUFA: Kostenlose Datenkopie", "https://www.meineschufa.de/de/datenkopie"],
  ["§ 675h BGB (Kündigung Girokonto)", "https://www.gesetze-im-internet.de/bgb/__675h.html"],
  ["§ 22 EStG (256-Euro-Grenze)", "https://www.gesetze-im-internet.de/estg/__22.html"],
  ["§ 263 StGB (Betrug)", "https://www.gesetze-im-internet.de/stgb/__263.html"],
  ["§ 8 EinSiG (Einlagensicherung)", "https://www.gesetze-im-internet.de/einsig/__8.html"],
];
