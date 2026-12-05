-- Kontoführung je Aktion: wann ist das Konto kostenlos, was kostet es sonst?
-- Kann gefahrlos mehrfach laufen. Leer heißt immer: noch nicht geprüft.
--   fee       Kontoführung in € pro Monat, wenn keine Bedingung erfüllt ist (0 = immer kostenlos)
--   free_in   kostenlos ab so viel € Geldeingang pro Monat
--   free_age  kostenlos unter so vielen Jahren
--   free_edu  true: das Alter zählt nur in Schule, Ausbildung oder Studium
--   fee_note  weitere Wege zum kostenlosen Konto oder Einschränkungen, ein bis zwei Sätze

alter table public.offers add column if not exists fee numeric(6,2);
alter table public.offers add column if not exists free_in integer;
alter table public.offers add column if not exists free_age integer;
alter table public.offers add column if not exists free_edu boolean not null default false;
alter table public.offers add column if not exists fee_note text;

alter table public.offers drop constraint if exists offers_fee_ok;
alter table public.offers add constraint offers_fee_ok check (
  (fee is null or fee between 0 and 100)
  and (free_in is null or free_in between 1 and 100000)
  and (free_age is null or free_age between 1 and 120)
  and (fee_note is null or char_length(fee_note) <= 300)
);

grant insert (fee, free_in, free_age, free_edu, fee_note) on public.offers to authenticated;
grant update (fee, free_in, free_age, free_edu, fee_note) on public.offers to authenticated;
