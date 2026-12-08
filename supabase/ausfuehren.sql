-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0020_absahner.sql
-- ============================================================
-- Prämien-Absahner des Monats: Wer von mir und meinen Freunden hat im
-- letzten Kalendermonat (Zeit Berlin) am meisten Neukundenprämien bekommen?
-- Gezählt wird jede Aktion aus dem Pool, die als „Prämie da“ abgehakt wurde
-- (Tabelle completions), mit dem Betrag aus dem Pool. Nur die Nummer eins,
-- kein Ranking. Freunde sehen ihre geschafften Aktionen ohnehin gegenseitig.
-- Kann mehrfach laufen.

create or replace function public.friends_absahner()
returns table (id uuid, first_name text, last_name text, color text, is_admin boolean,
               amount integer, done integer)
language sql stable security definer set search_path = '' as $$
  with people as (
    select auth.uid() as uid where auth.uid() is not null
    union
    select case when f.requester = auth.uid() then f.addressee else f.requester end
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester, f.addressee)
  ), m as (
    select public.berlin_month_start() as stop,
      ((date_trunc('month', now() at time zone 'Europe/Berlin') - interval '1 month') at time zone 'Europe/Berlin') as start
  ), sums as (
    select c.user_id as uid, sum(o.amount)::int as amount, count(*)::int as done
    from public.completions c
    join public.offers o on o.id = c.offer_id
    join people pe on pe.uid = c.user_id, m
    where c.completed_at >= m.start and c.completed_at < m.stop
    group by c.user_id
  )
  select p.id, p.first_name, p.last_name, p.color, p.is_admin, s.amount, s.done
  from sums s join public.profiles p on p.id = s.uid
  where s.amount > 0
  order by s.amount desc, s.done desc, p.first_name, p.id
  limit 1
$$;

revoke all on function public.friends_absahner() from public, anon;
grant execute on function public.friends_absahner() to authenticated;

