-- Prämio · Schritt 1: Konten, öffentliche Profile, private Daten mit Sync
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Kann gefahrlos mehrfach ausgeführt werden.

-- ---------------------------------------------------------------
-- Öffentliches Profil: nur der Name. Jeder angemeldete Nutzer sieht ihn,
-- damit Freunde einander finden können. Mehr ist hier absichtlich nicht drin.
-- ---------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  first_name  text not null default '' check (char_length(first_name) <= 50),
  last_name   text not null default '' check (char_length(last_name) <= 50),
  color       text not null default '#1d64d8' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profile: Angemeldete sehen Namen" on public.profiles;
create policy "Profile: Angemeldete sehen Namen" on public.profiles
  for select to authenticated using (true);

drop policy if exists "Profile: eigenes anlegen" on public.profiles;
create policy "Profile: eigenes anlegen" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "Profile: eigenes ändern" on public.profiles;
create policy "Profile: eigenes ändern" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Admin-Recht kann sich niemand selbst geben: nur diese Spalten sind beschreibbar.
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, first_name, last_name, color) on public.profiles to authenticated;
grant update (first_name, last_name, color) on public.profiles to authenticated;
grant select on public.profiles to authenticated;

-- ---------------------------------------------------------------
-- Private Daten (Aktionen, Geburtsdatum, Bank-Historie, Einstellungen).
-- Nur die Person selbst kann sie lesen oder schreiben.
-- "version" verhindert, dass zwei Geräte sich still überschreiben.
-- ---------------------------------------------------------------
create table if not exists public.user_state (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb not null,
  version     bigint not null default 1,
  updated_at  timestamptz not null default now(),
  constraint user_state_size check (pg_column_size(data) < 1000000)
);

alter table public.user_state enable row level security;

drop policy if exists "Daten: nur eigene" on public.user_state;
create policy "Daten: nur eigene" on public.user_state
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_state from anon;
grant select, insert, update, delete on public.user_state to authenticated;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists user_state_touch on public.user_state;
create trigger user_state_touch before update on public.user_state
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------
-- Konto löschen (Recht auf Löschung): entfernt den Login und über
-- "on delete cascade" auch Profil und alle privaten Daten.
-- ---------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
