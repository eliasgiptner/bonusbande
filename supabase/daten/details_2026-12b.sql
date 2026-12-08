-- DKB Visa Kreditkarte: Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (braucht 0018_sperre_kreditkarte.sql).
-- Quelle: dkb.de/privatkunden/karten/visa-kreditkarte, Aktionsbedingungen (abgerufen 07.12.2026):
--   „Teilnahmeberechtigt sind ausschließlich volljährige natürliche Personen, die keine Visa Kreditkarte bei der DKB
--   haben oder in den letzten 12 Monaten hatten (unabhängig davon, ob die Karte noch aktiv ist oder bereits gekündigt
--   wurde).“ Ein DKB-Girokonto allein schließt also nicht aus. Kann gefahrlos mehrfach laufen.
update public.offers set lock_scope = 'karte', lock_months = 12
where bank = 'DKB' and valid_until = '2026-12-14';
