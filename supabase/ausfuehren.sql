-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0018_sperre_kreditkarte.sql
-- ============================================================
-- Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (z. B. DKB Visa Kreditkarte):
-- lock_scope bekommt den Wert 'karte'. Sonst unverändert wie in 0011. Kann gefahrlos mehrfach laufen.
alter table public.offers drop constraint if exists offers_details_ok;
alter table public.offers add constraint offers_details_ok check (
  (lock_scope is null or lock_scope in ('konto', 'alle', 'karte'))
  and (lock_banks is null or char_length(lock_banks) <= 200)
  and (product is null or char_length(product) <= 120)
  and (payout_kind is null or payout_kind in ('geld', 'gutschein', 'punkte', 'zins', 'sache'))
  and (payout_note is null or char_length(payout_note) <= 100)
  and (promo_code is null or (char_length(promo_code) between 1 and 60 and promo_code !~ '[[:space:]]'))
  and (open_via is null or open_via in ('online', 'filiale'))
  and (ident is null or ident in ('video', 'post', 'eid'))
  and (source is null or (char_length(source) <= 500 and source ~* '^https://[^[:space:]"''<>]+$'))
);


-- ============================================================
-- supabase/daten/details_2026-12b.sql
-- ============================================================
-- DKB Visa Kreditkarte: Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (braucht 0018_sperre_kreditkarte.sql).
-- Quelle: dkb.de/privatkunden/karten/visa-kreditkarte, Aktionsbedingungen (abgerufen 07.12.2026):
--   „Teilnahmeberechtigt sind ausschließlich volljährige natürliche Personen, die keine Visa Kreditkarte bei der DKB
--   haben oder in den letzten 12 Monaten hatten (unabhängig davon, ob die Karte noch aktiv ist oder bereits gekündigt
--   wurde).“ Ein DKB-Girokonto allein schließt also nicht aus. Kann gefahrlos mehrfach laufen.
update public.offers set lock_scope = 'karte', lock_months = 12
where bank = 'DKB' and valid_until = '2026-12-14';

