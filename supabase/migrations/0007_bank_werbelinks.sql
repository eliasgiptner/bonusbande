-- Prämio · Werbelinks je Bank („Werbelink-Portfolio“)
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- Jede Person kann unter „Deine Banken“ pro Bank einen Werbelink hinterlegen.
-- Freunde (und bei Admins alle) sehen ihn im Profil. Gibt es für eine Aktion dieser Bank
-- keinen eigenen Link der Person, wird der Bank-Link in der Werber-Auswahl angeboten.
-- Ein Link speziell für eine Aktion geht immer vor.

-- Vergleichsform eines Banknamens, wie bankKey()/norm() in src/lib/banks.js (ohne die Liste der Varianten):
-- klein, Umlaute ausgeschrieben, ohne Rechtsform, ohne Leer- und Satzzeichen, ohne das Wort "bank".
create or replace function public.bank_norm(s text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(replace(t, 'bank', ''), ''), t) from (
    select regexp_replace(
             regexp_replace(
               replace(replace(replace(replace(replace(replace(lower(coalesce(s, '')),
                 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'), '&', 'und'), '+', 'plus'),
               '\m(ag|gmbh|se|eg|kgaa|kg|aktiengesellschaft|niederlassung deutschland|deutschland)\M', ' ', 'g'),
             '[^a-z0-9]+', '', 'g') as t
  ) x
$$;

create table if not exists public.bank_refs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank        text not null check (char_length(btrim(bank)) between 1 and 80),
  code        text not null check (char_length(btrim(code)) between 1 and 300),
  created_at  timestamptz not null default now()
);
create unique index if not exists bank_refs_user_bank on public.bank_refs (user_id, public.bank_norm(bank));
alter table public.bank_refs enable row level security;

drop policy if exists "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs;
create policy "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs
  for select to authenticated
  using (user_id = auth.uid() or public.is_friend(user_id) or public.is_admin_user(user_id));
drop policy if exists "Bank-Werbelinks: eigene anlegen" on public.bank_refs;
create policy "Bank-Werbelinks: eigene anlegen" on public.bank_refs
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Bank-Werbelinks: eigene ändern" on public.bank_refs;
create policy "Bank-Werbelinks: eigene ändern" on public.bank_refs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Bank-Werbelinks: eigene löschen" on public.bank_refs;
create policy "Bank-Werbelinks: eigene löschen" on public.bank_refs
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.bank_refs from anon, authenticated;
grant select, delete on public.bank_refs to authenticated;
grant insert (bank, code) on public.bank_refs to authenticated;
grant update (code) on public.bank_refs to authenticated;

-- Spam-Bremse: höchstens 60 Banken pro Person.
create or replace function public.bank_refs_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.bank_refs where user_id = new.user_id) >= 60 then
    raise exception 'Höchstens 60 Bank-Werbelinks';
  end if;
  return new;
end $$;
drop trigger if exists bank_refs_limit on public.bank_refs;
create trigger bank_refs_limit before insert on public.bank_refs
  for each row execute function public.bank_refs_limit();

-- Werbelinks für eine Aktion, die aus einem Bank-Link entstanden sind, sind markiert.
-- Ändert die Person später selbst den Link einer Aktion, ist er ab dann ihr eigener für diese Aktion.
alter table public.ref_links add column if not exists from_bank boolean not null default false;

create or replace function public.ref_links_own_edit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and new.code is distinct from old.code then new.from_bank := false; end if;
  return new;
end $$;
drop trigger if exists ref_links_own_edit on public.ref_links;
create trigger ref_links_own_edit before update on public.ref_links
  for each row execute function public.ref_links_own_edit();

-- Bank-Link geändert oder gelöscht: die daraus entstandenen Links der Aktionen mitziehen.
create or replace function public.bank_refs_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    update public.ref_links l set code = new.code
    from public.offers o
    where l.offer_id = o.id and l.user_id = new.user_id and l.from_bank
      and public.bank_norm(o.bank) = public.bank_norm(new.bank);
    return new;
  end if;
  delete from public.ref_links l using public.offers o
  where l.offer_id = o.id and l.user_id = old.user_id and l.from_bank
    and public.bank_norm(o.bank) = public.bank_norm(old.bank);
  return old;
end $$;
drop trigger if exists bank_refs_sync on public.bank_refs;
create trigger bank_refs_sync after update or delete on public.bank_refs
  for each row execute function public.bank_refs_sync();

-- Werber-Auswahl: wie bisher, aber Bank-Links von Freunden (und Admins) ohne eigenen Link für
-- diese Aktion werden vorher als Link der Aktion angelegt. So zählen Plätze und Erfolge wie gewohnt.
drop function if exists public.ref_choices(uuid);
create function public.ref_choices(p_offer uuid)
returns table (ref_id uuid, user_id uuid, code text, used integer, done integer, is_dev boolean, from_bank boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null then return; end if;
  insert into public.ref_links (offer_id, user_id, code, from_bank)
  select o.id, b.user_id, b.code, true
  from public.offers o
  join public.bank_refs b on public.bank_norm(b.bank) = public.bank_norm(o.bank)
  where o.id = p_offer and o.status = 'ok'
    and b.user_id <> auth.uid() and (public.is_friend(b.user_id) or public.is_admin_user(b.user_id))
  on conflict (offer_id, user_id) do nothing;
  return query
  select l.id, l.user_id, l.code,
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id),
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id and u.status = 'done'),
         public.is_admin_user(l.user_id), l.from_bank
  from public.ref_links l
  where l.offer_id = p_offer
    and (l.user_id = auth.uid() or public.is_friend(l.user_id) or public.is_admin_user(l.user_id));
end $$;
revoke all on function public.ref_choices(uuid) from public, anon;
grant execute on function public.ref_choices(uuid) to authenticated;
