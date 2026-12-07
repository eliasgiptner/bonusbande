-- Prämio · Push an das Prämio-Team, wenn jemand eine Aktion einreicht.
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Braucht 0005_push.sql (Warteschlange). Benachrichtigt alle Admins mit angemeldetem Gerät,
-- außer der Person, die eingereicht hat. Eine Nachricht je Aktion.

create or replace function public.push_on_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if new.status <> 'review' then return null; end if;
  for r in
    select p.id from public.profiles p
    where p.is_admin and p.id is distinct from new.created_by
  loop
    perform public.push_enqueue(r.id, 'offer-review:' || new.id,
      'Neue Aktion zum Prüfen',
      coalesce(public.push_first_name(new.created_by), 'Jemand') || ' hat ' || left(new.bank, 60)
        || case when new.amount > 0 then ' (' || new.amount || ' €)' else '' end || ' eingereicht.',
      '/?tab=acc&admin=1');
  end loop;
  return null;
end $$;
revoke all on function public.push_on_offer() from public, anon, authenticated;
drop trigger if exists push_offer on public.offers;
create trigger push_offer after insert on public.offers
  for each row execute function public.push_on_offer();
