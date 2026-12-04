-- Jeder Name (Vor- und Nachname zusammen) darf es bei Prämio nur einmal geben.
-- Groß-/Kleinschreibung und doppelte Leerzeichen zählen nicht. Bereits doppelte Namen
-- bleiben erhalten, sie lassen sich nur nicht neu vergeben.
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.

create or replace function public.name_key(f text, l text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(f, '') || ' ' || coalesce(l, '')), '\s+', ' ', 'g'))
$$;

-- Für die App: Ist der Name noch frei? (Der eigene zählt nicht.)
create or replace function public.name_free(p_first text, p_last text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.name_key(p_first, p_last) = ''
      or not exists (select 1 from public.profiles p
                     where public.name_key(p.first_name, p.last_name) = public.name_key(p_first, p_last)
                       and p.id is distinct from auth.uid())
$$;
revoke all on function public.name_free(text, text) from public, anon;
grant execute on function public.name_free(text, text) to authenticated;

-- Die eigentliche Sperre: greift bei jeder Anmeldung und Namensänderung, auch gleichzeitig.
create or replace function public.profiles_name_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text := public.name_key(new.first_name, new.last_name);
begin
  if k = '' then return new; end if;
  if tg_op = 'UPDATE' and k = public.name_key(old.first_name, old.last_name) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('praemio-name:' || k));
  if exists (select 1 from public.profiles p where p.id <> new.id and public.name_key(p.first_name, p.last_name) = k) then
    raise exception 'NAME_VERGEBEN';
  end if;
  return new;
end $$;
drop trigger if exists profiles_name_guard on public.profiles;
create trigger profiles_name_guard before insert or update of first_name, last_name on public.profiles
  for each row execute function public.profiles_name_guard();
