-- Prämio · Fristen je Aktion, damit die App nach jedem Schritt das nächste Datum setzen kann.
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- Alle Felder sind freiwillig. Leer heißt „steht nicht in den Bedingungen“: Die App schätzt dann
-- und zeigt das Datum als „geschätzt“ an.
--   cond_months    Bedingungen innerhalb von so vielen Monaten nach der Eröffnung erfüllen
--   cond_until     … oder bis zu diesem festen Tag
--   payout_months  Prämie etwa so viele Monate nach der Eröffnung
--   payout_date    … oder an/bis zu diesem festen Tag
--   keep_months    Konto mindestens so viele Monate nach der Eröffnung behalten (0 = nur bis zur Prämie)

alter table public.offers add column if not exists cond_months   integer check (cond_months between 0 and 60);
alter table public.offers add column if not exists cond_until    date;
alter table public.offers add column if not exists payout_months integer check (payout_months between 0 and 60);
alter table public.offers add column if not exists payout_date   date;
alter table public.offers add column if not exists keep_months   integer check (keep_months between 0 and 120);

grant insert (cond_months, cond_until, payout_months, payout_date, keep_months) on public.offers to authenticated;
grant update (cond_months, cond_until, payout_months, payout_date, keep_months) on public.offers to authenticated;
