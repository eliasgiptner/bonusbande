-- Profil-Übersicht: Was hat eine Person insgesamt mit Prämio gemacht?
-- amount: Summe der Prämien aller Pool-Aktionen, die sie als „Prämie da“
--         abgehakt hat (Tabelle completions), seit Beginn.
-- done:   Anzahl dieser Aktionen.
-- recruited: Wie viele verschiedene Leute haben über ihren Werbelink ein
--         Konto eröffnet (oder die Aktion geschafft)?
-- Sichtbar nur für die Person selbst und ihre Freunde, sonst keine Zeile.
-- Kann mehrfach laufen.

create or replace function public.person_stats(p_user uuid)
returns table (amount integer, done integer, recruited integer)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select sum(o.amount)::int from public.completions c join public.offers o on o.id = c.offer_id
              where c.user_id = p_user), 0),
    (select count(*)::int from public.completions c where c.user_id = p_user),
    (select count(distinct u.user_id)::int from public.ref_uses u join public.ref_links l on l.id = u.ref_id
      where l.user_id = p_user and u.user_id <> p_user and (u.status = 'done' or u.opened_at is not null))
  where auth.uid() is not null and p_user is not null
    and (p_user = auth.uid() or public.is_friend(p_user))
$$;

revoke all on function public.person_stats(uuid) from public, anon;
grant execute on function public.person_stats(uuid) to authenticated;
