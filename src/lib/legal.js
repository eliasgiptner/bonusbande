/* Impressum und Datenschutzerklärung.
   Das ist keine Rechtsberatung. Bei Unsicherheit einen Generator (z. B. von e-recht24)
   oder eine Anwältin/einen Anwalt fragen.
   Die Texte sind festes HTML ohne Nutzereingaben. */

export const OWNER = {
  name: "Elias Giptner",
  street: "Menterstraße 43",
  city: "81247 München",
  email: "eliasgiptner@gmail.com",
};

export const IMPRESSUM = `
<p><b>Angaben gemäß § 5 DDG</b></p>
<p>${OWNER.name}<br>${OWNER.street}<br>${OWNER.city}</p>
<p><b>Kontakt</b><br>E-Mail: ${OWNER.email}</p>
<p><b>Verantwortlich für den Inhalt</b><br>${OWNER.name}, Anschrift wie oben</p>
<p><b>Hinweis</b><br>Prämio ist ein privates, nicht-kommerzielles Projekt. Die Angaben zu Prämienaktionen und Zinsen stammen aus der Community und werden vor der Freigabe geprüft, trotzdem ohne Gewähr. Maßgeblich sind immer die Bedingungen der jeweiligen Bank. Prämio gibt keine Anlage-, Steuer- oder Rechtsberatung.</p>
<p><b>Links zu Banken</b><br>Für Inhalte verlinkter Seiten sind ausschließlich deren Betreiber verantwortlich.</p>`;

export const DATENSCHUTZ = `
<p><b>1. Wer ist verantwortlich?</b><br>${OWNER.name}, ${OWNER.street}, ${OWNER.city}, E-Mail: ${OWNER.email}</p>

<p><b>2. Was speichert Prämio?</b></p>
<ul>
<li><b>Ohne Konto</b> bleiben alle Eingaben (Aktionen, Fristen, Profil, Geburtsdatum) nur im Speicher deines Browsers auf deinem Gerät. Wir bekommen davon nichts.</li>
<li><b>Mit Konto</b> speichern wir deine E-Mail-Adresse und ein verschlüsseltes Passwort (Anmeldung), deinen Vor- und Nachnamen (für andere Nutzer sichtbar, damit Freunde dich finden) und eine Kopie deiner App-Daten, damit sie auf all deinen Geräten gleich sind. Diese Kopie sieht nur dein eigenes Konto.</li>
<li><b>Community</b>: Freundschaften, geschaffte Aktionen, bei welchen Aktionen du ein Konto eröffnet hast (sieht nur du), geteilte Werbelinks und Chat-Beiträge. Freunde sehen deine geschafften Aktionen, deine Ranking-Punkte, deine Werbelinks und, falls du es freigibst, wie viel du als Geld-Partner vorstrecken kannst. Öffentliche Chat-Beiträge sehen alle angemeldeten Nutzer mit deinem Namen.</li>
<li><b>Gemeldete Aktionen und Nachrichten an das Prämio-Team</b> mit deinem Namen.</li>
</ul>
<p>Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO). Wir verwenden keine Werbe- oder Analyse-Tracker und keine Cookies zu Werbezwecken. Im Browser-Speicher liegt nur, was die App zum Funktionieren braucht (deine Daten und deine Anmeldung).</p>

<p><b>3. Wer hilft uns dabei?</b></p>
<ul>
<li><b>Vercel Inc.</b> (USA) liefert die App aus. Dabei werden technisch nötige Daten wie IP-Adresse und Zeitpunkt kurz verarbeitet. Grundlage: berechtigtes Interesse am sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO) und EU-Standardvertragsklauseln.</li>
<li><b>Supabase Inc.</b> betreibt Datenbank und Anmeldung. Serverstandort: Irland (EU, AWS eu-west-1). Mit Supabase besteht ein Auftragsverarbeitungsvertrag (Data Processing Addendum, Bestandteil der Nutzungsbedingungen von Supabase) nach Art. 28 DSGVO; für Übermittlungen in die USA gelten EU-Standardvertragsklauseln.</li>
<li>Die Schriftart ist in die App eingebaut, es werden keine Schriften von Google geladen.</li>
</ul>

<p><b>4. Wie lange?</b><br>Bis du dein Konto löschst. Das geht jederzeit unter Konto, „Konto löschen“. Dann werden dein Konto, deine gespeicherten Daten, Freundschaften, Werbelinks und Chat-Beiträge sofort gelöscht. Von dir gemeldete und freigegebene Aktionen bleiben ohne Bezug zu dir im Pool.</p>

<p><b>5. Deine Rechte</b><br>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit (unter Konto, „Backup herunterladen“) und Widerspruch. Schreib dafür an ${OWNER.email}. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Bayerischen Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach.</p>

<p><b>6. Sicherheit</b><br>Die Verbindung ist verschlüsselt (HTTPS). In der Datenbank regeln Zugriffsregeln, dass jede Person nur sieht, was für sie bestimmt ist.</p>

<p>Stand: 3. Dezember 2026</p>`;
