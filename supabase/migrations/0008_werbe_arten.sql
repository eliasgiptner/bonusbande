-- Prämio · Werbe-Arten je Bank
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
-- Braucht 0007_bank_werbelinks.sql.
--
-- Banken werben sehr unterschiedlich. Die App kennt vier Arten:
--   link          Ein Link oder Code, mehrfach nutzbar (so wie bisher).
--   einzeln       Für jede geworbene Person ein eigener Link oder Code. Der Werber legt ein
--                 Link-Register an, die App teilt jedem Freund beim Auswählen den nächsten freien zu.
--   nachtraeglich Kein Link. Der Werber meldet die geworbene Person nach der Eröffnung selbst bei der
--                 Bank (z. B. Postbank: Formular „Jetzt Prämie sichern“). Die App sagt ihm Bescheid.
--   angabe        Kein Link. Die geworbene Person gibt bei der Eröffnung Angaben des Werbers an.
-- Dazu ein Limit: höchstens so viele Personen pro Monat, Quartal, (Kalender-)Jahr oder insgesamt.
--
-- Die Art und das Limit einer Bank pflegt das Prämio-Team in bank_info, nur wenn sie belegt sind
-- (offizielle Bedingungen, Quelle in "source"). Fehlt eine Angabe, stellt der Werber sie selbst ein.
-- Wer schon außerhalb der App geworben hat, trägt das ein (ext_used), damit das Limit stimmt.

-- ---------------------------------------------------------------
-- Werbe-Regeln je Bank (vom Prämio-Team, für alle lesbar)
-- ---------------------------------------------------------------
create table if not exists public.bank_info (
  id            uuid primary key default gen_random_uuid(),
  bank          text not null check (char_length(btrim(bank)) between 1 and 80),
  ref_kind      text check (ref_kind in ('link', 'einzeln', 'nachtraeglich', 'angabe')),
  ref_max       integer check (ref_max between 0 and 1000),        -- 0 = unbegrenzt, leer = unbekannt
  ref_period    text not null default 'jahr' check (ref_period in ('monat', 'quartal', 'jahr', 'gesamt')),
  claim_months  integer check (claim_months between 0 and 24),     -- so viele Monate nach der Eröffnung melden bzw. Code eingeben
  ref_note      text not null default '' check (char_length(ref_note) <= 400),
  source        text not null default '' check (source = '' or (source ~* '^https://[^[:space:]"''<>]+$' and char_length(source) <= 500)),
  checked_at    date,
  updated_at    timestamptz not null default now()
);
create unique index if not exists bank_info_bank on public.bank_info (public.bank_norm(bank));
alter table public.bank_info enable row level security;
drop policy if exists "Bank-Regeln: alle lesen" on public.bank_info;
create policy "Bank-Regeln: alle lesen" on public.bank_info for select to anon, authenticated using (true);
drop policy if exists "Bank-Regeln: Admin anlegen" on public.bank_info;
create policy "Bank-Regeln: Admin anlegen" on public.bank_info for insert to authenticated with check (public.is_admin());
drop policy if exists "Bank-Regeln: Admin ändern" on public.bank_info;
create policy "Bank-Regeln: Admin ändern" on public.bank_info for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Bank-Regeln: Admin löschen" on public.bank_info;
create policy "Bank-Regeln: Admin löschen" on public.bank_info for delete to authenticated using (public.is_admin());
revoke all on public.bank_info from anon, authenticated;
grant select on public.bank_info to anon, authenticated;
grant insert (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source, checked_at),
      update (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source, checked_at),
      delete on public.bank_info to authenticated;

-- ---------------------------------------------------------------
-- Eigene Angaben des Werbers je Bank (zusätzlich zu 0007)
-- ---------------------------------------------------------------
alter table public.bank_refs add column if not exists own_kind   text check (own_kind in ('link', 'einzeln', 'nachtraeglich', 'angabe'));
alter table public.bank_refs add column if not exists own_max    integer check (own_max between 0 and 1000);
alter table public.bank_refs add column if not exists own_period text not null default 'jahr' check (own_period in ('monat', 'quartal', 'jahr', 'gesamt'));
alter table public.bank_refs add column if not exists ext_used   integer not null default 0 check (ext_used between 0 and 1000);
alter table public.bank_refs add column if not exists ext_at     date;
grant insert (own_kind, own_max, own_period, ext_used, ext_at), update (own_kind, own_max, own_period, ext_used, ext_at)
  on public.bank_refs to authenticated;

-- Ein Link ist nur bei „link“ Pflicht. Bei den anderen Arten darf das Feld leer sein
-- (bei „angabe“ steht dort, was die geworbene Person angeben soll).
alter table public.bank_refs drop constraint if exists bank_refs_code_check;
alter table public.bank_refs drop constraint if exists bank_refs_code_len;
alter table public.bank_refs add constraint bank_refs_code_len check (char_length(code) <= 300);
alter table public.ref_links drop constraint if exists ref_links_code_check;
alter table public.ref_links drop constraint if exists ref_links_code_len;
alter table public.ref_links add constraint ref_links_code_len
  check (char_length(code) <= 300 and (from_bank or char_length(btrim(code)) >= 1));

-- Welche Regel gilt für diesen Werber bei dieser Bank? bank_info geht vor, sonst die eigene Angabe.
create or replace function public.ref_rule(p_user uuid, p_bank text,
  out kind text, out max_n integer, out period text, out claim_months integer, out note text)
language sql stable security definer set search_path = '' as $$
  select coalesce(i.ref_kind, r.own_kind, 'link'),
         case when i.ref_max is not null then i.ref_max else r.own_max end,
         case when i.ref_max is not null then i.ref_period else coalesce(r.own_period, 'jahr') end,
         i.claim_months, coalesce(i.ref_note, '')
  from (select 1) d
  left join public.bank_info i on public.bank_norm(i.bank) = public.bank_norm(p_bank)
  left join public.bank_refs r on r.user_id = p_user and public.bank_norm(r.bank) = public.bank_norm(p_bank)
$$;
revoke all on function public.ref_rule(uuid, text) from public, anon, authenticated;

create or replace function public.bank_refs_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(new.code) = '' and coalesce((select i.ref_kind from public.bank_info i
      where public.bank_norm(i.bank) = public.bank_norm(new.bank)), new.own_kind, 'link') = 'link' then
    raise exception 'Bitte einen Link oder Code eingeben';
  end if;
  if tg_op = 'INSERT' or new.ext_used is distinct from old.ext_used then new.ext_at := current_date; end if;
  return new;
end $$;
drop trigger if exists bank_refs_check on public.bank_refs;
create trigger bank_refs_check before insert or update on public.bank_refs
  for each row execute function public.bank_refs_check();

-- Beginn des laufenden Zeitraums
create or replace function public.ref_period_start(p text) returns timestamptz
language sql stable set search_path = '' as $$
  select case p when 'monat' then date_trunc('month', now()) when 'quartal' then date_trunc('quarter', now())
                when 'jahr' then date_trunc('year', now()) else '-infinity'::timestamptz end
$$;

-- ---------------------------------------------------------------
-- Link-Register für „einzeln“: jeder Link wird genau einer Person zugeteilt
-- ---------------------------------------------------------------
create table if not exists public.bank_ref_codes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank         text not null check (char_length(btrim(bank)) between 1 and 80),
  code         text not null check (char_length(btrim(code)) between 1 and 300),
  given_to     uuid references auth.users (id) on delete set null,
  given_offer  uuid references public.offers (id) on delete set null,
  given_at     timestamptz,
  created_at   timestamptz not null default now()
);
-- Reihenfolge der Eingabe: der zuerst eingetragene Link wird zuerst vergeben
alter table public.bank_ref_codes add column if not exists pos bigserial;
create index if not exists bank_ref_codes_user on public.bank_ref_codes (user_id, public.bank_norm(bank));
alter table public.bank_ref_codes enable row level security;
drop policy if exists "Link-Register: eigene und zugeteilte" on public.bank_ref_codes;
create policy "Link-Register: eigene und zugeteilte" on public.bank_ref_codes
  for select to authenticated using (user_id = auth.uid() or given_to = auth.uid());
drop policy if exists "Link-Register: eigene anlegen" on public.bank_ref_codes;
create policy "Link-Register: eigene anlegen" on public.bank_ref_codes
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Link-Register: eigene löschen" on public.bank_ref_codes;
create policy "Link-Register: eigene löschen" on public.bank_ref_codes
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.bank_ref_codes from anon, authenticated;
grant select, delete on public.bank_ref_codes to authenticated;
grant insert (bank, code) on public.bank_ref_codes to authenticated;

create or replace function public.bank_ref_codes_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.bank_ref_codes where user_id = new.user_id) >= 300 then
    raise exception 'Höchstens 300 Links im Register';
  end if;
  return new;
end $$;
drop trigger if exists bank_ref_codes_limit on public.bank_ref_codes;
create trigger bank_ref_codes_limit before insert on public.bank_ref_codes
  for each row execute function public.bank_ref_codes_limit();

-- ---------------------------------------------------------------
-- Geworbene: Kontoeröffnung und Meldung durch den Werber
-- ---------------------------------------------------------------
alter table public.ref_uses add column if not exists opened_at   date;          -- von der geworbenen Person: Konto eröffnet
alter table public.ref_uses add column if not exists reported_at timestamptz;   -- vom Werber: bei der Bank gemeldet
grant update (opened_at) on public.ref_uses to authenticated;

-- Wie viele hat dieser Werber bei dieser Bank im laufenden Zeitraum schon geworben (ohne p_except)?
create or replace function public.ref_bank_used(p_user uuid, p_bank text, p_period text, p_except uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.ref_uses u
            join public.ref_links l on l.id = u.ref_id join public.offers o on o.id = l.offer_id
           where l.user_id = p_user and public.bank_norm(o.bank) = public.bank_norm(p_bank)
             and u.created_at >= public.ref_period_start(p_period)
             and u.user_id is distinct from p_except)
       + coalesce((select r.ext_used from public.bank_refs r
           where r.user_id = p_user and public.bank_norm(r.bank) = public.bank_norm(p_bank)
             and (p_period = 'gesamt' or r.ext_at is null or r.ext_at >= public.ref_period_start(p_period)::date)), 0)
$$;
revoke all on function public.ref_bank_used(uuid, text, text, uuid) from public, anon, authenticated;

-- Wie viele kann dieser Werber bei dieser Bank noch werben? null = unbegrenzt.
create or replace function public.ref_bank_free(p_user uuid, p_bank text, p_except uuid) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare r record; f integer; c integer;
begin
  select * into r from public.ref_rule(p_user, p_bank);
  if r.max_n is not null and r.max_n > 0 then
    f := greatest(r.max_n - public.ref_bank_used(p_user, p_bank, r.period, p_except), 0);
  end if;
  if r.kind = 'einzeln' then
    select count(*)::int into c from public.bank_ref_codes k
     where k.user_id = p_user and public.bank_norm(k.bank) = public.bank_norm(p_bank) and k.given_to is null;
    f := least(coalesce(f, c), c);
  end if;
  return f;
end $$;
revoke all on function public.ref_bank_free(uuid, text, uuid) from public, anon, authenticated;

-- Werbelimit der Aktion (wie bisher) und jetzt auch Limit und freie Links der Bank.
-- Wer den Link schon gewählt hat, behält ihn.
create or replace function public.ref_has_space(p_ref uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v record; f integer;
begin
  select k.user_id, o.bank, o.ref_limit into v
  from public.ref_links k join public.offers o on o.id = k.offer_id where k.id = p_ref;
  if not found then return false; end if;
  if exists (select 1 from public.ref_uses u where u.ref_id = p_ref and u.user_id = auth.uid()) then return true; end if;
  if v.ref_limit > 0 and (select count(*) from public.ref_uses u where u.ref_id = p_ref and u.user_id <> auth.uid()) >= v.ref_limit then
    return false;
  end if;
  f := public.ref_bank_free(v.user_id, v.bank, auth.uid());
  return f is null or f > 0;
end $$;

-- Art des Links: „einzeln“ gilt nur für Links aus dem Bank-Register, ein eigener Link für eine Aktion ist mehrfach nutzbar.
create or replace function public.ref_kind_of(p_ref uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when x.kind = 'einzeln' and not l.from_bank then 'link' else x.kind end
  from public.ref_links l join public.offers o on o.id = l.offer_id
  cross join lateral public.ref_rule(l.user_id, o.bank) x
  where l.id = p_ref
$$;
revoke all on function public.ref_kind_of(uuid) from public, anon, authenticated;

-- Zuteilen und Freigeben von Einzel-Links, Bescheid an den Werber bei „nachträglich melden“
create or replace function public.ref_uses_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w uuid; b text; k text; nm text; cm integer;
begin
  -- Alten Einzel-Link freigeben, solange das Konto noch nicht eröffnet ist
  if tg_op in ('UPDATE', 'DELETE') and old.opened_at is null and old.status = 'started'
     and (tg_op = 'DELETE' or new.ref_id is distinct from old.ref_id) then
    update public.bank_ref_codes set given_to = null, given_offer = null, given_at = null
     where given_to = old.user_id and given_offer = old.offer_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  select l.user_id, o.bank into w, b from public.ref_links l join public.offers o on o.id = l.offer_id where l.id = new.ref_id;
  k := public.ref_kind_of(new.ref_id);

  if k = 'einzeln' and (tg_op = 'INSERT' or new.ref_id is distinct from old.ref_id)
     and not exists (select 1 from public.bank_ref_codes where given_to = new.user_id and given_offer = new.offer_id) then
    update public.bank_ref_codes set given_to = new.user_id, given_offer = new.offer_id, given_at = now()
     where id = (select id from public.bank_ref_codes
                  where user_id = w and public.bank_norm(bank) = public.bank_norm(b) and given_to is null
                  order by pos limit 1 for update skip locked);
    if not found then raise exception 'Keine freien Werbelinks mehr'; end if;
  end if;

  if k = 'nachtraeglich' and new.opened_at is not null and (tg_op = 'INSERT' or old.opened_at is null) then
    nm := public.push_first_name(new.user_id);
    cm := (select x.claim_months from public.ref_rule(w, b) x);
    perform public.push_enqueue(w, 'melden-' || new.user_id || '-' || new.offer_id,
      'Jetzt bei ' || b || ' melden',
      nm || ' hat das Konto eröffnet. Melde die Werbung bei der Bank'
        || case when cm is not null then ' bis ' || to_char(new.opened_at + make_interval(months => cm), 'DD.MM.YYYY') else '' end || '.',
      '/');
  end if;
  return new;
end $$;
drop trigger if exists ref_uses_sync on public.ref_uses;
create trigger ref_uses_sync after insert or update or delete on public.ref_uses
  for each row execute function public.ref_uses_sync();

-- Ich bin die geworbene Person: welchen Link/Code soll ich nutzen?
create or replace function public.ref_my_code(p_offer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when public.ref_kind_of(u.ref_id) = 'einzeln'
              then (select k.code from public.bank_ref_codes k where k.given_to = auth.uid() and k.given_offer = p_offer limit 1)
              else l.code end
  from public.ref_uses u join public.ref_links l on l.id = u.ref_id
  where u.user_id = auth.uid() and u.offer_id = p_offer
$$;
revoke all on function public.ref_my_code(uuid) from public, anon;
grant execute on function public.ref_my_code(uuid) to authenticated;

-- Ich bin der Werber: wer hat mich gewählt? (Freunde; bei „nachträglich“ alle, die ich melden muss)
create or replace function public.my_referrals()
returns table (user_id uuid, offer_id uuid, bank text, kind text, status text, created_at timestamptz,
               opened_at date, reported_at timestamptz, claim_until date)
language sql stable security definer set search_path = '' as $$
  select u.user_id, u.offer_id, o.bank, public.ref_kind_of(l.id), u.status, u.created_at, u.opened_at, u.reported_at,
         case when u.opened_at is not null and x.claim_months is not null
              then (u.opened_at + make_interval(months => x.claim_months))::date end
  from public.ref_uses u
  join public.ref_links l on l.id = u.ref_id
  join public.offers o on o.id = u.offer_id
  cross join lateral public.ref_rule(l.user_id, o.bank) x
  where l.user_id = auth.uid()
    and (public.is_friend(u.user_id) or public.ref_kind_of(l.id) = 'nachtraeglich')
  order by u.created_at desc
  limit 300
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Werber: „bei der Bank gemeldet“ abhaken (oder zurücknehmen)
create or replace function public.ref_mark_reported(p_user uuid, p_offer uuid, p_done boolean) returns void
language sql security definer set search_path = '' as $$
  update public.ref_uses u set reported_at = case when p_done then now() end
  from public.ref_links l
  where l.id = u.ref_id and l.user_id = auth.uid() and u.user_id = p_user and u.offer_id = p_offer
$$;
revoke all on function public.ref_mark_reported(uuid, uuid, boolean) from public, anon;
grant execute on function public.ref_mark_reported(uuid, uuid, boolean) to authenticated;

-- Werbe-Portfolio einer Person: eigenes, von Freunden, vom Prämio-Team. Einzel-Links selbst bleiben verborgen.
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
  order by r.bank
$$;
revoke all on function public.bank_refs_of(uuid) from public, anon;
grant execute on function public.bank_refs_of(uuid) to authenticated;

-- Bank-Link gelöscht: auch die noch nicht vergebenen Einzel-Links dieser Bank weg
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
  delete from public.bank_ref_codes k
  where k.user_id = old.user_id and public.bank_norm(k.bank) = public.bank_norm(old.bank) and k.given_to is null;
  return old;
end $$;

-- Werber-Auswahl: dazu Art, freie Plätze, Meldefrist und Hinweis. Einzel-Links werden nicht gezeigt,
-- nur der, der mir schon zugeteilt ist.
drop function if exists public.ref_choices(uuid);
create function public.ref_choices(p_offer uuid)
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
    and (l.user_id = auth.uid() or public.is_friend(l.user_id) or public.is_admin_user(l.user_id));
end $$;
revoke all on function public.ref_choices(uuid) from public, anon;
grant execute on function public.ref_choices(uuid) to authenticated;
