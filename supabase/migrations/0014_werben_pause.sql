-- Prämio · Werben pausieren vor der Kündigung, Kündigungslink je Bank.
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
--
-- ref_pauses: Ab diesem Tag bietet die App meine Werbelinks für diese Bank niemandem mehr an
-- (Werber-Auswahl, Profil). So eröffnet niemand über mich, kurz bevor ich das Konto kündige und
-- deshalb keine Werber-Prämie mehr bekomme. Wer meinen Link schon gewählt hat, behält ihn.
-- Die App setzt den Tag selbst (aus „Kündigen ab“ der eigenen Aktion), der Werber kann ihn aufheben.
--
-- bank_info.cancel_url: offizielle Seite der Bank, auf der man das Konto kündigt (vom Prämio-Team).

create table if not exists public.ref_pauses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank        text not null check (char_length(btrim(bank)) between 1 and 80),
  pause_from  date not null,
  updated_at  timestamptz not null default now()
);
create unique index if not exists ref_pauses_user_bank on public.ref_pauses (user_id, public.bank_norm(bank));
alter table public.ref_pauses enable row level security;
drop policy if exists "Werbe-Pause: eigene sehen" on public.ref_pauses;
create policy "Werbe-Pause: eigene sehen" on public.ref_pauses for select to authenticated using (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene anlegen" on public.ref_pauses;
create policy "Werbe-Pause: eigene anlegen" on public.ref_pauses for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene ändern" on public.ref_pauses;
create policy "Werbe-Pause: eigene ändern" on public.ref_pauses for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene löschen" on public.ref_pauses;
create policy "Werbe-Pause: eigene löschen" on public.ref_pauses for delete to authenticated using (user_id = auth.uid());
revoke all on public.ref_pauses from anon, authenticated;
grant select, delete on public.ref_pauses to authenticated;
grant insert (bank, pause_from), update (pause_from) on public.ref_pauses to authenticated;

create or replace function public.ref_pauses_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ref_pauses where user_id = new.user_id) >= 60 then
    raise exception 'Zu viele Einträge';
  end if;
  return new;
end $$;
drop trigger if exists ref_pauses_limit on public.ref_pauses;
create trigger ref_pauses_limit before insert on public.ref_pauses for each row execute function public.ref_pauses_limit();

-- Ist das Werben dieser Person für diese Bank gerade pausiert?
create or replace function public.ref_paused(p_user uuid, p_bank text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ref_pauses p
                 where p.user_id = p_user and public.bank_norm(p.bank) = public.bank_norm(p_bank)
                   and p.pause_from <= current_date)
$$;
revoke all on function public.ref_paused(uuid, text) from public, anon;
-- Die Leseregel von bank_refs ruft sie auf, deshalb dürfen angemeldete Nutzer sie ausführen.
grant execute on function public.ref_paused(uuid, text) to authenticated;

-- Wie 0008, dazu: pausierte Links nimmt niemand mehr neu
create or replace function public.ref_has_space(p_ref uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v record; f integer;
begin
  select k.user_id, o.bank, o.ref_limit into v
  from public.ref_links k join public.offers o on o.id = k.offer_id where k.id = p_ref;
  if not found then return false; end if;
  if exists (select 1 from public.ref_uses u where u.ref_id = p_ref and u.user_id = auth.uid()) then return true; end if;
  if public.ref_paused(v.user_id, v.bank) then return false; end if;
  if v.ref_limit > 0 and (select count(*) from public.ref_uses u where u.ref_id = p_ref and u.user_id <> auth.uid()) >= v.ref_limit then
    return false;
  end if;
  f := public.ref_bank_free(v.user_id, v.bank, auth.uid());
  return f is null or f > 0;
end $$;

-- Wie 0008, dazu: pausierte Links fehlen in der Auswahl (außer dem eigenen und dem schon gewählten)
create or replace function public.ref_choices(p_offer uuid)
returns table (ref_id uuid, user_id uuid, code text, used integer, done integer, is_dev boolean, from_bank boolean,
               kind text, free integer, claim_months integer, note text)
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
  select l.id, l.user_id,
         case when public.ref_kind_of(l.id) = 'einzeln'
              then coalesce((select k.code from public.bank_ref_codes k where k.given_to = auth.uid() and k.given_offer = p_offer limit 1), '')
              else l.code end,
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id),
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id and u.status = 'done'),
         public.is_admin_user(l.user_id), l.from_bank,
         public.ref_kind_of(l.id),
         public.ref_bank_free(l.user_id, o.bank, auth.uid()),
         x.claim_months, x.note
  from public.ref_links l
  join public.offers o on o.id = l.offer_id
  cross join lateral public.ref_rule(l.user_id, o.bank) x
  where l.offer_id = p_offer
    and (l.user_id = auth.uid() or public.is_friend(l.user_id) or public.is_admin_user(l.user_id))
    and (l.user_id = auth.uid() or not public.ref_paused(l.user_id, o.bank)
         or exists (select 1 from public.ref_uses u where u.ref_id = l.id and u.user_id = auth.uid()));
end $$;
revoke all on function public.ref_choices(uuid) from public, anon;
grant execute on function public.ref_choices(uuid) to authenticated;

-- Wie 0008, dazu: pausierte Banken sieht nur die Person selbst
create or replace function public.bank_refs_of(p_user uuid)
returns table (bank text, code text, kind text, free integer, used integer, max_n integer, period text,
               claim_months integer, note text, ext_used integer)
language sql stable security definer set search_path = '' as $$
  select r.bank, case when x.kind = 'einzeln' then '' else r.code end, x.kind,
         public.ref_bank_free(r.user_id, r.bank, null),
         public.ref_bank_used(r.user_id, r.bank, x.period, null),
         x.max_n, x.period, x.claim_months, x.note,
         case when r.user_id = auth.uid() then r.ext_used end
  from public.bank_refs r cross join lateral public.ref_rule(r.user_id, r.bank) x
  where r.user_id = p_user
    and (p_user = auth.uid() or public.is_friend(p_user) or public.is_admin_user(p_user))
    and (p_user = auth.uid() or not public.ref_paused(r.user_id, r.bank))
  order by r.bank
$$;
revoke all on function public.bank_refs_of(uuid) from public, anon;
grant execute on function public.bank_refs_of(uuid) to authenticated;

-- Auch direkt aus der Tabelle: pausierte Bank-Links sieht nur die Person selbst
drop policy if exists "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs;
create policy "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs
  for select to authenticated
  using (user_id = auth.uid()
         or ((public.is_friend(user_id) or public.is_admin_user(user_id)) and not public.ref_paused(user_id, bank)));

-- Kündigungsseite je Bank
alter table public.bank_info add column if not exists cancel_url text not null default '';
alter table public.bank_info drop constraint if exists bank_info_cancel_url_ok;
alter table public.bank_info add constraint bank_info_cancel_url_ok
  check (cancel_url = '' or (cancel_url ~* '^https://[^[:space:]"''<>]+$' and char_length(cancel_url) <= 500));
grant insert (cancel_url), update (cancel_url) on public.bank_info to authenticated;
