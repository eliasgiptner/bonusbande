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
