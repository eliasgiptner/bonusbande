-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0007_bank_werbelinks.sql
-- ============================================================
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


-- ============================================================
-- supabase/migrations/0008_werbe_arten.sql
-- ============================================================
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


-- ============================================================
-- supabase/daten/werbe_arten.sql
-- ============================================================
-- Werbe-Arten der Banken (bank_info), nur aus offiziellen Bedingungen der Bank.
-- Erst ausführen, wenn 0008_werbe_arten.sql gelaufen ist. Kann gefahrlos mehrfach laufen
-- (vorhandene Einträge derselben Bank werden aktualisiert).
--
-- Spalten: ref_kind link | einzeln | nachtraeglich | angabe
--          ref_max  0 = unbegrenzt, null = steht nicht in den Bedingungen
--          ref_period monat | quartal | jahr | gesamt
--          claim_months  Frist zum Melden (nachtraeglich) bzw. zur Code-Eingabe, in Monaten nach der Eröffnung
-- Neue Banken: eine Zeile in "values" ergänzen. Anleitung: docs/ANGEBOTE.md

insert into public.bank_info (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source, checked_at)
select v.bank, v.kind, v.max_n, v.period, v.claim, v.note, v.source, v.checked::date
from (values
  -- Postbank Freundschaftswerbung, Teilnahmebedingungen Stand 01.01.2026, abgerufen 05.12.2026:
  -- kein Link, Werber beantragt die Prämie über „Jetzt Prämie sichern“ (online oder Filiale),
  -- „innerhalb von 3 Monaten nach Produkteröffnung“, „jährlich bis zu 10 Personen“.
  -- Der Werber braucht Name, Adresse und Filial-/Kundennummer der geworbenen Person.
  ('Postbank', 'nachtraeglich', 10, 'jahr', 3,
   'Der Werber beantragt die Prämie nach deiner Eröffnung über „Jetzt Prämie sichern“ auf postbank.de oder in der Filiale. Dafür braucht er deinen Namen, deine Adresse und deine Kundennummer.',
   'https://www.postbank.de/privatkunden/produkte/konten-karten/girokonten/freundschaftswerbung.html', '2026-12-05')
) as v(bank, kind, max_n, period, claim, note, source, checked)
on conflict (public.bank_norm(bank)) do update set
  ref_kind = excluded.ref_kind, ref_max = excluded.ref_max, ref_period = excluded.ref_period,
  claim_months = excluded.claim_months, ref_note = excluded.ref_note, source = excluded.source,
  checked_at = excluded.checked_at, updated_at = now();


-- ============================================================
-- supabase/migrations/0009_bedingungen.sql
-- ============================================================
-- Prämio · Bedingungs-Bausteine je Aktion
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- Statt nur „x von n Schritten“ kann eine Aktion eine Liste von Bausteinen haben, z. B.
--   [{"t":"geld","n":2,"mon":true,"folge":true,"min":700,"bis_m":4},{"t":"login","n":1},{"t":"einw","n":1}]
-- Aufbau und Typen: src/lib/parts.js und docs/ANGEBOTE.md. Leer (null) = wie bisher.
-- Der Fortschritt jeder Person bleibt in ihren eigenen Daten (wie bisher die Schritte).

create or replace function public.offer_parts_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare e jsonb; k text;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 12 or length(p::text) > 6000 then return false; end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if not (e->>'t' = any (array['geld','karte','lastschrift','ueberweisung','trans','sparplan','trade','wechsel',
                                 'guthaben','login','einw','karte_ant','sonst'])) then return false; end if;
    for k in select jsonb_object_keys(e) loop
      if not (k = any (array['t','n','mon','je','folge','min','ab_m','bis_m','bis','txt','opt','amt'])) then return false; end if;
    end loop;
    if e ? 'n' and (jsonb_typeof(e->'n') <> 'number' or (e->>'n')::numeric not between 1 and 100) then return false; end if;
    if e ? 'je' and (jsonb_typeof(e->'je') <> 'number' or (e->>'je')::numeric not between 1 and 100) then return false; end if;
    if e ? 'min' and (jsonb_typeof(e->'min') <> 'number' or (e->>'min')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'ab_m' and (jsonb_typeof(e->'ab_m') <> 'number' or (e->>'ab_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'bis_m' and (jsonb_typeof(e->'bis_m') <> 'number' or (e->>'bis_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'amt' and (jsonb_typeof(e->'amt') <> 'number' or (e->>'amt')::numeric not between 0 and 100000) then return false; end if;
    if e ? 'bis' and (jsonb_typeof(e->'bis') <> 'string' or e->>'bis' !~ '^\d{4}-\d{2}-\d{2}$') then return false; end if;
    if e ? 'txt' and (jsonb_typeof(e->'txt') <> 'string' or length(e->>'txt') > 200) then return false; end if;
    if e->>'t' = 'sonst' and coalesce(btrim(e->>'txt'), '') = '' then return false; end if;
  end loop;
  return true;
end $$;

alter table public.offers add column if not exists parts jsonb;
alter table public.offers drop constraint if exists offers_parts_ok;
alter table public.offers add constraint offers_parts_ok check (public.offer_parts_ok(parts));
grant insert (parts), update (parts) on public.offers to authenticated;


-- ============================================================
-- supabase/daten/bedingungen_2026-12.sql
-- ============================================================
-- Bedingungs-Bausteine für die vorhandenen Aktionen.
-- Erst ausführen, wenn 0009_bedingungen.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- Aktionen, die schon Bausteine haben (z. B. im Admin-Bereich geändert), bleiben unverändert.
-- Inhalt: nur, was in den geprüften Bedingungen dieser Aktionen steht (aktionen_2026-12.sql, -12b.sql,
-- offizielle Teilnahmebedingungen, abgerufen am 03.12.2026). Aufbau: src/lib/parts.js, docs/ANGEBOTE.md.
-- Deutsche Bank und Postbank (Neukundenaktionen) haben keine Bedingung außer der Eröffnung: keine Bausteine.

update public.offers o set parts = v.parts::jsonb
from (values
  ('ING', '2026-12-15',
   '[{"t":"geld","n":2,"mon":true,"folge":true,"min":1000,"bis_m":4,"txt":"Unter 28 Jahren je 700 €. Auch in Teilbeträgen, z. B. Gehalt, Kindergeld, BAföG."},
     {"t":"login","n":1},
     {"t":"einw","n":1,"txt":"„Tipps für Sie persönlich“ innerhalb von 4 Wochen erteilen und bis zur Prämie nicht widerrufen."}]'),
  ('comdirect', '2027-02-14',
   '[{"t":"einw","n":1,"txt":"Werbe-E-Mails der Commerzbank, bei der Eröffnung; bis zur Prämie nicht widerrufen."},
     {"t":"trans","n":5,"min":25,"bis_m":3,"txt":"Überweisung, Ein-/Auszahlung, Lastschrift oder Abheben."}]'),
  ('1822direkt', '2026-12-07',
   '[{"t":"geld","n":2,"mon":true,"folge":true,"min":700,"bis":"2027-03-31","txt":"Aus Lohn, Gehalt, Rente, Besoldung oder BAföG. Keine Eigenüberweisungen, keine Überweisungen von Privatpersonen."}]'),
  ('Consorsbank', '2027-01-31',
   '[{"t":"geld","n":3,"mon":true,"folge":true,"min":1500,"bis_m":4,"txt":"Von einer anderen Bank."},
     {"t":"einw","n":1,"bis_m":3,"txt":"E-Mail-Werbung, spätestens im 3. Monat; bis zur Gutschrift behalten."}]'),
  ('DKB', '2026-12-14',
   '[{"t":"karte","n":3,"min":5,"bis":"2027-01-15","txt":"Im Handel oder online. Abheben und Glücksspiel zählen nicht."}]')
) as v(bank, until, parts)
where o.bank = v.bank and o.valid_until = v.until::date and o.parts is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set parts = '[{"t":"trans","n":3,"mon":true,"je":5,"min":25,"bis_m":3,"txt":"Z. B. Gehalt, Miete, Energieversorger. Keine Eigenüberweisungen."},
  {"t":"einw","n":1,"bis_m":3,"txt":"Werbe-E-Mails und -Anrufe, bei der Eröffnung oder innerhalb von 3 Monaten."}]'::jsonb
where bank = 'Commerzbank' and valid_until is null and parts is null;


-- ============================================================
-- supabase/migrations/0010_kontofuehrung.sql
-- ============================================================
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


-- ============================================================
-- supabase/daten/kontofuehrung_2026-12.sql
-- ============================================================
-- Kontoführung der vorhandenen Aktionen: wann ist das Konto kostenlos, was kostet es sonst?
-- Erst ausführen, wenn 0010_kontofuehrung.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- Aktionen, bei denen die Kontoführung schon eingetragen ist (z. B. im Admin-Bereich), bleiben unverändert.
-- Nur aus offiziellen Seiten der Banken, abgerufen am 05.12.2026:
--   comdirect:   Preis- und Leistungsverzeichnis gültig ab 15.07.2026 (comdirect.de/cms/docs/cori7105.pdf),
--                Girokonto Aktiv; comdirect.de/faq/girokonto-bedingungen
--   1822direkt:  1822direkt.de/girokonto/ („Konditionen im Überblick“)
--   DKB:         dkb.de/privatkunden/girokonto (FAQ „Wann ist mein Girokonto kostenlos?“)
--   Commerzbank: Entgeltinformation GiroKonto (commerzbank.de/portal/media/efw-dokumente/ent_girokonto.pdf)
--   Postbank:    postbank.de/privatkunden/produkte/konten-karten/girokonten.html
--   Deutsche Bank: deutsche-bank.de/pk/konto-und-karte/konten-im-ueberblick/konten-im-vergleich.html
-- ING und Consorsbank fehlen: Ihre Seiten ließen sich nicht abrufen. Bitte im Admin-Bereich nachtragen
-- (Aktion bearbeiten → Kontoführung), sobald die Bedingungen geprüft sind.

update public.offers o set fee = v.fee, free_in = v.free_in, free_age = v.free_age, free_edu = v.free_edu, fee_note = v.note
from (values
  ('comdirect', '2027-02-14', 4.90, 700, 28, true,
   'Auch kostenlos mit 3 Zahlungen per Apple Pay oder Google Pay oder 1 Trade bzw. Wertpapiersparplan im Monat. Bargeld, Gutschriften aus dem Ausland und eigene comdirect-Konten zählen nicht als Geldeingang.'),
  ('1822direkt', '2026-12-07', 4.90, 700, 30, false, null),
  ('DKB', '2026-12-14', 4.50, 700, 28, false,
   'Gilt für das erste DKB-Girokonto. Die 700 € dürfen aus mehreren Eingängen bestehen. Die Visa Kreditkarte kostet zusätzlich 2,49 € im Monat.'),
  ('Postbank', '2026-12-30', 5.90, 900, null, false,
   'Werte für Giro pur. Giro start direkt ist bis einschließlich 21 Jahre ohne Grundpreis. Giro extra plus ist ab 3.000 € Geldeingang im Monat ohne Grundpreis, sonst 11,90 €.'),
  ('Deutsche Bank', '2026-12-31', 6.90, null, null, false,
   'Werte für das AktivKonto. Das Junge Konto ist ohne Grundpreis für Schüler, Azubis, Studierende und Bundesfreiwillige bis 30 Jahre mit Meldeadresse in der EU.')
) as v(bank, until, fee, free_in, free_age, free_edu, note)
where o.bank = v.bank and o.valid_until = v.until::date
  and o.fee is null and o.free_in is null and o.free_age is null and o.fee_note is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set fee = 4.90,
  fee_note = 'Kostenlos in jedem Monat mit Vermögenswerten ab 50.000 € (Konten und Depot unter einer Kundennummer). Die ersten 3 Monate kostet das Konto nichts.'
where bank = 'Commerzbank' and valid_until is null
  and fee is null and free_in is null and free_age is null and fee_note is null;


-- ============================================================
-- supabase/daten/kontofuehrung_2026-12b.sql
-- ============================================================
-- Kontoführung für ING und Consorsbank (ihre eigenen Seiten blocken automatische Abrufe).
-- Erst ausführen, wenn 0010_kontofuehrung.sql gelaufen ist. Kann gefahrlos mehrfach laufen;
-- schon eingetragene Werte (z. B. im Admin-Bereich) bleiben unverändert.
-- Quellen nach docs/ANGEBOTE.md, Stufe 2 (nicht die Bank selbst), abgerufen am 05.12.2026:
--   Finanztip, „Girokonto-Vergleich 12/2026“ (finanztip.de/girokonto/):
--     ING: „kostenlos – falls regelmäßig 1.000 Euro darauf eingehen. Ist dies nicht der Fall, musst Du 4,90 Euro
--          bezahlen. Du musst die Gebühr ebenfalls nicht zahlen, wenn Du noch nicht 28 bist.“
--     Consorsbank: „regelmäßig 700 Euro jeden Monat … Geschieht das nicht, kostet es Dich vier Euro im Monat …
--          Auch wenn Du unter 31 Jahre alt bist, verzichtet die Bank auf die Kontoführungsgebühr.“
--   Biallo (biallo.de/girokonto/) bestätigt die Consorsbank: „keine Kontoführungsgebühr unter 31 Jahren oder bei
--          mehr als 700 Euro Geldeingang“.
-- ING nur aus einer Quelle: bei Gelegenheit mit ing.de/girokonto/konditionen/ abgleichen.

update public.offers o set fee = v.fee, free_in = v.free_in, free_age = v.free_age
from (values
  ('ING', '2026-12-15', 4.90, 1000, 28),
  ('Consorsbank', '2027-01-31', 4.00, 700, 31)
) as v(bank, until, fee, free_in, free_age)
where o.bank = v.bank and o.valid_until = v.until::date
  and o.fee is null and o.free_in is null and o.free_age is null and o.fee_note is null;


-- ============================================================
-- supabase/migrations/0011_aktion_details.sql
-- ============================================================
-- Prämio · Einheitliche Angaben je Aktion: wer darf mitmachen, was gibt es, was ist beim Antrag wichtig
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Leer (null) heißt immer: steht nicht in den Bedingungen bzw. noch nicht geprüft. Anleitung: docs/ANGEBOTE.md
--
-- Wer darf mitmachen
--   lock_never   true: nur wer noch nie Kunde der Bank war (lock_months gilt dann nicht)
--   lock_scope   'konto': die Sperre gilt nur für ein früheres Girokonto; 'alle': für jedes Produkt (auch Depot, Tagesgeld, Karte)
--   lock_banks   weitere Banken, deren Kunden ausgeschlossen sind, durch Komma getrennt
--   lock_group   true: Kunden der anderen Banken derselben Gruppe sind ausgeschlossen (z. B. comdirect bei der
--                Commerzbank; Gruppen in src/lib/banks.js); false: ausdrücklich nicht; null: steht nicht da
--   resident_de  true: Wohnsitz (und meist Steuerpflicht) in Deutschland nötig
--   product      für welches Konto die Aktion gilt, z. B. „Giro pur, Giro plus“ (nicht fürs Basiskonto)
-- Was du bekommst
--   payout_kind  'geld' | 'gutschein' | 'punkte' | 'zins' | 'sache'; amount ist immer der Wert in Euro
--   payout_note  z. B. „Amazon-Gutschein“, „Miles & More Meilen“
-- Wichtig beim Antrag
--   promo_code   Aktionscode, der beim Antrag eingegeben werden muss
--   open_via     'online' | 'filiale': nur dieser Weg zählt
--   ident        'video' | 'post' | 'eid': nur diese Legitimation zählt
--   ref_combo    false: nicht mit Kunden werben Kunden kombinierbar; true: ausdrücklich kombinierbar
--   source, checked_at  Quelle (https) und Prüfdatum
--
-- Bausteine (offers.parts) bekommen zwei Felder: sum (Summe in €; mit "mon" je Monat) und fremd (nicht von eigenen Konten).

alter table public.offers add column if not exists lock_never  boolean not null default false;
alter table public.offers add column if not exists lock_scope  text;
alter table public.offers add column if not exists lock_banks  text;
alter table public.offers add column if not exists lock_group  boolean;
alter table public.offers add column if not exists resident_de boolean;
alter table public.offers add column if not exists product     text;
alter table public.offers add column if not exists payout_kind text;
alter table public.offers add column if not exists payout_note text;
alter table public.offers add column if not exists promo_code  text;
alter table public.offers add column if not exists open_via    text;
alter table public.offers add column if not exists ident       text;
alter table public.offers add column if not exists ref_combo   boolean;
alter table public.offers add column if not exists source      text;
alter table public.offers add column if not exists checked_at  date;

alter table public.offers drop constraint if exists offers_details_ok;
alter table public.offers add constraint offers_details_ok check (
  (lock_scope is null or lock_scope in ('konto', 'alle'))
  and (lock_banks is null or char_length(lock_banks) <= 200)
  and (product is null or char_length(product) <= 120)
  and (payout_kind is null or payout_kind in ('geld', 'gutschein', 'punkte', 'zins', 'sache'))
  and (payout_note is null or char_length(payout_note) <= 100)
  and (promo_code is null or (char_length(promo_code) between 1 and 60 and promo_code !~ '[[:space:]]'))
  and (open_via is null or open_via in ('online', 'filiale'))
  and (ident is null or ident in ('video', 'post', 'eid'))
  and (source is null or (char_length(source) <= 500 and source ~* '^https://[^[:space:]"''<>]+$'))
);

grant insert (lock_never, lock_scope, lock_banks, lock_group, resident_de, product, payout_kind, payout_note, promo_code,
              open_via, ident, ref_combo, source, checked_at) on public.offers to authenticated;
grant update (lock_never, lock_scope, lock_banks, lock_group, resident_de, product, payout_kind, payout_note, promo_code,
              open_via, ident, ref_combo, source, checked_at) on public.offers to authenticated;

-- Bausteine: neue Felder sum und fremd erlauben
create or replace function public.offer_parts_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare e jsonb; k text;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 12 or length(p::text) > 6000 then return false; end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if not (e->>'t' = any (array['geld','karte','lastschrift','ueberweisung','trans','sparplan','trade','wechsel',
                                 'guthaben','login','einw','karte_ant','sonst'])) then return false; end if;
    for k in select jsonb_object_keys(e) loop
      if not (k = any (array['t','n','mon','je','folge','min','sum','fremd','ab_m','bis_m','bis','txt','opt','amt'])) then return false; end if;
    end loop;
    if e ? 'n' and (jsonb_typeof(e->'n') <> 'number' or (e->>'n')::numeric not between 1 and 100) then return false; end if;
    if e ? 'je' and (jsonb_typeof(e->'je') <> 'number' or (e->>'je')::numeric not between 1 and 100) then return false; end if;
    if e ? 'min' and (jsonb_typeof(e->'min') <> 'number' or (e->>'min')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'sum' and (jsonb_typeof(e->'sum') <> 'number' or (e->>'sum')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'fremd' and jsonb_typeof(e->'fremd') <> 'boolean' then return false; end if;
    if e ? 'ab_m' and (jsonb_typeof(e->'ab_m') <> 'number' or (e->>'ab_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'bis_m' and (jsonb_typeof(e->'bis_m') <> 'number' or (e->>'bis_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'amt' and (jsonb_typeof(e->'amt') <> 'number' or (e->>'amt')::numeric not between 0 and 100000) then return false; end if;
    if e ? 'bis' and (jsonb_typeof(e->'bis') <> 'string' or e->>'bis' !~ '^\d{4}-\d{2}-\d{2}$') then return false; end if;
    if e ? 'txt' and (jsonb_typeof(e->'txt') <> 'string' or length(e->>'txt') > 200) then return false; end if;
    if e->>'t' = 'sonst' and coalesce(btrim(e->>'txt'), '') = '' then return false; end if;
  end loop;
  return true;
end $$;


-- ============================================================
-- supabase/daten/details_2026-12.sql
-- ============================================================
-- Neue Angaben (0011_aktion_details.sql) für die vorhandenen Aktionen.
-- Erst ausführen, wenn 0011 gelaufen ist (steht in derselben Sammeldatei davor). Kann gefahrlos mehrfach laufen;
-- Aktionen, die schon eine Quelle haben (z. B. im Admin-Bereich bearbeitet), bleiben unverändert.
-- Nur, was in den offiziellen Bedingungen der Bank steht. Was dort nicht steht, bleibt leer (null).
-- Quellen (Teilnahmebedingungen auf der Seite der Bank):
--   ING            ing.de/girokonto/ (05.12.2026): „Die Aktion gilt nicht, wenn Sie in den letzten 12 Monaten ein
--                  Girokonto / Girokonto Future bei uns hatten … nicht für das Girokonto Junior.“ Gutschrift aufs Tagesgeldkonto.
--   Deutsche Bank  deutsche-bank.de/…/konten-im-vergleich.html (05.12.2026): „Bei erfolgreichem Online-Neuabschluss eines
--                  Deutsche Bank AktivKontos, BestKontos oder Jungen Kontos … volljährige Personen mit Hauptwohnsitz in
--                  Deutschland … in den letzten sechs Monaten … kein Girokonto der Marke Deutsche Bank geführt“.
--   Postbank       postbank.de/…/girokonten.html, Teilnahmebedingungen 222 € (05.12.2026): „Giro pur, Giro plus, Giro extra
--                  plus, Giro start direkt … Hauptwohnsitz in Deutschland … über die Website postbank.de, die Postbank App
--                  oder das Postbank Online-Banking … kein Girokonto bei der Postbank geführt“.
--   comdirect      comdirect.de/konto/girokonto.html (03.12.2026; die Seite blockt seitdem automatische Abrufe):
--                  „Neukunde ist, wer in den letzten 6 Monaten vor Kontoeröffnung nicht bereits Kunde von comdirect –
--                  eine Marke der Commerzbank AG war.“ Jedes Produkt zählt, die Marke Commerzbank ist nicht genannt.
--   Commerzbank    commerzbank.de/…/kostenloses-girokonto/ (05.12.2026): „Kein Commerzbank Girokonto in den letzten
--                  24 Monaten, Online-Kontoeröffnung“, GiroKonto 100 € Startguthaben. Ob ein comdirect-Konto zählt
--                  (comdirect ist ebenfalls die Commerzbank AG), steht nicht da: lock_group bleibt leer.
--                  KwK-Bedingungen (Stand 12.11.2026) sagen „nicht mit anderen Aktionsangeboten kombinierbar“, nennen
--                  das Startguthaben aber für dieselben Konten: unklar, ref_combo bleibt leer.
--   Consorsbank    consorsbank.de/web/Girokonto (05.12.2026): „Privatkunden, die in den letzten 6 Monaten kein Girokonto
--                  bei der Consorsbank geführt haben“; Prämie aufs neue Girokonto.
--   DKB            dkb.de/privatkunden/karten/visa-kreditkarte (05.12.2026): erste Visa Kreditkarte; gesperrt ist nur, wer
--                  in den letzten 12 Monaten eine Visa Kreditkarte der DKB hatte (lock_scope kennt nur Girokonto/alles,
--                  daher leer = vorsichtig jedes Produkt); Gutschrift am 31.01.2027 aufs Kreditkartenkonto.
--   1822direkt     Bedingungen derzeit nicht vollständig abrufbar, Aktion endet am 07.12.2026: keine neuen Angaben.
-- Kombination mit Kunden werben Kunden steht bei keiner dieser Aktionen eindeutig in den Bedingungen.

update public.offers o set
  lock_scope = v.scope, lock_group = v.grp, resident_de = v.de, product = v.product,
  payout_kind = 'geld', payout_note = v.note, open_via = v.via, source = v.src, checked_at = v.checked::date
from (values
  ('ING', '2026-12-15', 'konto', null::boolean, null::boolean, 'Girokonto oder Girokonto Future (nicht Girokonto Junior)',
   'Gutschrift aufs Extra-Konto (Tagesgeld)', null, 'https://www.ing.de/girokonto/', '2026-12-05'),
  ('Deutsche Bank', '2026-12-31', 'konto', false, true, 'AktivKonto, BestKonto oder Junges Konto',
   'Gutschrift bis spätestens Ende Februar 2027', 'online',
   'https://www.deutsche-bank.de/pk/konto-und-karte/konten-im-ueberblick/konten-im-vergleich.html', '2026-12-05'),
  ('Postbank', '2026-12-30', 'konto', false, true, 'Giro pur, Giro plus, Giro extra plus oder Giro start direkt',
   'Aufs neue Konto, spätestens im Februar 2027', 'online',
   'https://www.postbank.de/privatkunden/produkte/konten-karten/girokonten.html', '2026-12-05'),
  ('comdirect', '2027-02-14', 'alle', false, null, null,
   'Im 4. Monat nach Eröffnung aufs neue Girokonto', null, 'https://www.comdirect.de/konto/girokonto.html', '2026-12-03'),
  ('Consorsbank', '2027-01-31', 'konto', null, null, 'Erstes Consorsbank Girokonto',
   'Im Folgemonat aufs neue Girokonto', null, 'https://www.consorsbank.de/web/Girokonto', '2026-12-05'),
  ('DKB', '2026-12-14', null, null, null, 'Erste Visa Kreditkarte (nur wer in den letzten 12 Monaten keine DKB Visa Kreditkarte hatte)',
   'Am 31.01.2027 aufs Kreditkartenkonto', null, 'https://www.dkb.de/privatkunden/karten/visa-kreditkarte', '2026-12-05')
) as v(bank, until, scope, grp, de, product, note, via, src, checked)
where o.bank = v.bank and o.valid_until = v.until::date and o.source is null;

-- Commerzbank läuft ohne Enddatum
update public.offers set
  lock_scope = 'konto', product = 'GiroKonto', payout_kind = 'geld', payout_note = 'Startguthaben',
  open_via = 'online',
  source = 'https://www.commerzbank.de/konten-zahlungsverkehr/produkte/girokonten/kostenloses-girokonto/',
  checked_at = '2026-12-05'
where bank = 'Commerzbank' and valid_until is null and source is null;


-- ============================================================
-- supabase/daten/aktionen_2026-12c.sql
-- ============================================================
-- Neue Prämienaktionen (Stand 05.12.2026), mit allen Angaben (Fristen, Bausteine, Kontoführung, Details).
-- Erst ausführen, wenn 0011_aktion_details.sql gelaufen ist (steht in derselben Sammeldatei davor).
-- Kann gefahrlos mehrfach laufen: Eine Aktion wird nur angelegt, wenn es für dieselbe Bank mit demselben
-- Enddatum noch keine gibt. Gefunden über konto.org (nur Hinweis), alle Angaben aus den Teilnahmebedingungen
-- auf der Seite der Bank, abgerufen am 05.12.2026:
--   Berliner Volksbank  berliner-volksbank.de/privatkunden/girokonto-karten/kostenloses-girokonto.html (blauorange, 300 €)
--                       berliner-volksbank.de/privatkunden/girokonto-karten/girokonto.html (Girokonto, 200 €)
--                       „Es darf in den letzten 24 Monaten keine Kundenverbindung bei der Berliner Volksbank bestanden
--                       haben.“ „… nicht mit anderen Prämien, Boni oder sonstigen Aktionen kombinierbar.“ Basiskonten
--                       ausgenommen. blauorange „für alle von 18 bis 29 Jahren“, Kontoführung unter 30 kostenlos;
--                       Girokonto 3,95 € im Monat. Beide mit Kreditkarte („Bonität vorausgesetzt“).
--                       Geldeingänge: „Ab dem 2. Monat nach der Kontoeröffnung … (Beispiel: … am 27. Mai eröffnet …
--                       ab Juli“), daher ab_m 3; bis_m 6 endet etwas vor Ende des 5. Zählmonats (lieber zu früh).
--   UmweltBank          umweltbank.de/konto-karte/praemie/ (Bedingungen Stand 19.10.2026): 100 € aufs Girokonto, dazu
--                       50 € Spende an den NABU; ausgeschlossen, wer in den letzten 6 Monaten ein Girokonto dort hatte.
--                       Konto in den ersten 12 Monaten kostenlos, danach 4,90 €; Kreditkarte wird ausgegeben.
--   BBBank              bbbank.de/privatkunden/girokonto.html: Junges Girokonto (18–29) und Girokonto (ab 30), nur in
--                       der Filiale; 25 € für die Eröffnung, weitere 125 € bei 3 monatlichen Geldeingängen ab 500 € und
--                       2 Lastschriften in den ersten 3 Monaten; Neukunde = kein Girokonto in den letzten 24 Monaten.
-- Nicht dabei: BBVA (40 € mit Aktionscode) und Volkswagen Bank (200 €), weil sich die Seiten der Banken nicht
-- abrufen ließen; das Online-Konto der BBBank (50 €), weil die Bedingungen dort nicht vollständig stehen.

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months,
  ref_limit, schufa, status, reviewed_at, cond_months, payout_months, keep_months, parts,
  fee, free_in, free_age, free_edu, fee_note,
  lock_never, lock_scope, product, payout_kind, payout_note, open_via, ref_combo, source, checked_at)
select v.bank, v.amount, v.cond, 0, '', v.link, v.until::date, 18, v.max_age, v.lock, 0, v.schufa, 'ok', now(),
  v.cm, v.pm, null, v.parts::jsonb, v.fee, null, v.free_age, false, v.fee_note,
  false, v.scope, v.product, 'geld', v.note, v.via, v.combo, v.link, '2026-12-05'
from (values
  ('Berliner Volksbank', 300,
   'Girokonto blauorange online eröffnen (18 bis 29 Jahre). Ab dem 2. Monat nach der Eröffnung (Beispiel der Bank: Eröffnung am 27. Mai, gezählt wird ab Juli) 5 Monate lang je mindestens 400 € Geldeingang in einer Zahlung. In den ersten 4 Wochen Werbung per Telefon und E-Mail zustimmen und bis zum Bonus nicht widerrufen.',
   'https://www.berliner-volksbank.de/privatkunden/girokonto-karten/kostenloses-girokonto.html', '2026-12-16', 29, 24, true,
   6, 8,
   '[{"t":"geld","n":5,"mon":true,"min":400,"ab_m":3,"bis_m":6,"txt":"Jeweils in einer Zahlung, nicht aufgeteilt."},
     {"t":"einw","n":1,"bis_m":1,"txt":"Telefon und E-Mail, in den ersten 4 Wochen; bis zum Bonus nicht widerrufen."}]',
   null::numeric, 30, null,
   'alle', 'Girokonto blauorange (kein Basiskonto, kein P-Konto in den ersten 6 Monaten)',
   'Spätestens im 8. Monat aufs neue Girokonto', 'online', false),
  ('Berliner Volksbank', 200,
   'Girokonto online eröffnen. Ab dem 2. Monat nach der Eröffnung (Beispiel der Bank: Eröffnung am 27. Mai, gezählt wird ab Juli) 5 Monate lang je mindestens 700 € Geldeingang in einer Zahlung. In den ersten 4 Wochen Werbung per Telefon und E-Mail zustimmen und bis zum Bonus nicht widerrufen.',
   'https://www.berliner-volksbank.de/privatkunden/girokonto-karten/girokonto.html', '2027-01-28', 0, 24, true,
   6, 8,
   '[{"t":"geld","n":5,"mon":true,"min":700,"ab_m":3,"bis_m":6,"txt":"Jeweils in einer Zahlung, nicht aufgeteilt."},
     {"t":"einw","n":1,"bis_m":1,"txt":"Telefon und E-Mail, in den ersten 4 Wochen; bis zum Bonus nicht widerrufen."}]',
   3.95, null, null,
   'alle', 'Girokonto (kein Basiskonto, kein P-Konto in den ersten 6 Monaten)',
   'Spätestens im 8. Monat aufs neue Girokonto', 'online', false),
  ('UmweltBank', 100,
   'Girokonto eröffnen. In den ersten 3 Monaten mindestens ein Gehalts- oder Renteneingang und der Datenverarbeitung für passende Kundenansprache zustimmen (3 Monate nicht widerrufen). Dazu spendet die Bank 50 € an den NABU.',
   'https://www.umweltbank.de/konto-karte/praemie/', null, 0, 6, true,
   3, 4,
   '[{"t":"geld","n":1,"bis_m":3,"txt":"Gehalt, Rente, Pension, BAföG, Elterngeld, Kindergeld, Bürgergeld u. a."},
     {"t":"einw","n":1,"bis_m":3,"txt":"„Einwilligung in Datenverarbeitungen für eine passende Kundenansprache“, 3 Monate nicht widerrufen."}]',
   4.90, null, 'In den ersten 12 Monaten kostenlos.',
   'konto', 'Girokonto als Einzel- oder Gemeinschaftskonto',
   'Im 4. Monat aufs Girokonto, dazu 50 € Spende an den NABU', null, null::boolean),
  ('BBBank', 150,
   'Junges Girokonto (18 bis 29) oder Girokonto (ab 30) in einer Filiale eröffnen: 25 € für die Eröffnung. Weitere 125 € bei 3 monatlichen Geldeingängen von je mindestens 500 € und 2 Lastschriften in den ersten 3 Monaten.',
   'https://www.bbbank.de/privatkunden/girokonto.html', null, 0, 24, false,
   3, null,
   '[{"t":"geld","n":3,"mon":true,"min":500,"bis_m":3,"opt":true,"amt":125},
     {"t":"lastschrift","n":2,"bis_m":3,"opt":true,"txt":"Gehört zu den 125 €."}]',
   null, null, 'Junges Girokonto bis 29 Jahre kostenlos; Girokonto bei Eröffnung bis 31.12.2026 zwei Jahre kostenlos, danach 2,95 € im Monat.',
   'konto', 'Junges Girokonto oder Girokonto (Filiale)',
   '25 € für die Eröffnung, 125 € nach den Bedingungen', 'filiale', null)
) as v(bank, amount, cond, link, until, max_age, lock, schufa, cm, pm, parts, fee, free_age, fee_note,
       scope, product, note, via, combo)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until is not distinct from v.until::date
);


-- ============================================================
-- supabase/daten/aktionen_2026-12d.sql
-- ============================================================
-- Weitere Prämienaktionen (Stand 05.12.2026), mit allen Angaben (Fristen, Bausteine, Kontoführung, Details).
-- Erst ausführen, wenn 0011_aktion_details.sql gelaufen ist (steht in derselben Sammeldatei davor).
-- Kann gefahrlos mehrfach laufen (eine Aktion nur, wenn es für dieselbe Bank mit demselben Enddatum noch keine gibt).
-- Quellen, abgerufen am 05.12.2026:
--   Volkswagen Bank  volkswagenbank.de/girokonto-kreditkarte/girokonto.html (Fußnote 1): 200 € bis 30.12.2026 „nur für das
--                    erste Girokonto in Kombination mit einer kostenpflichtigen Visa Card (Jahresgebühr 33 Euro), sofern in den
--                    letzten 12 Monaten kein Girokonto bei der Volkswagen Bank oder Audi Bank … geführt wurde. In den ersten
--                    sechs Monaten … mindestens 1.000 Euro in einer Summe in drei aufeinanderfolgenden Monaten … Ausgenommen
--                    sind Geldeingänge von Ihren eigenen bei der Volkswagen Bank oder Audi Bank geführten Konten. Die Gutschrift
--                    erfolgt vier Wochen nach dem dritten Geldeingang“. Kontoführung 3 € im Monat.
--   PSD Bank RheinNeckarSaar  psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html
--                    (Fußnote 2): „100 Euro Extra Bonus für Neueröffnung des ersten PSD GiroKomfort-Kontos mit regelmäßigem
--                    monatlichen Gehaltseingang. Als Gehalt gelten auch Mieteinnahmen, Kindergeld oder Rente/Pension. … innerhalb
--                    von einem Monat nach dem ersten Gehaltseingang … Der erste Gehaltseingang muss innerhalb von 3 Monaten
--                    erfolgen.“ „Erstes“ Konto: lock_never mit lock_scope 'konto' (ein früheres Girokonto dort schließt aus).
--                    Bis 31.12.2026; erstes Jahr ohne Kontoführung, danach 4,90 € im Monat.
--   BBVA             Die Seite der Bank blockt automatische Abrufe. Nach der Regel in docs/ANGEBOTE.md (mehrere aktuelle
--                    Quellen stimmen überein): konto.org (Anbieterseite und Liste „Neukundenaktionen im Dezember“: 40 € mit
--                    Code „BONUS“ auf der letzten Antragsseite, gültig bis 31.12.2026), dealdoktor.de, schnaeppchenfuchs.com
--                    und reisetopia.de (40 € mit Code BONUS; Auszahlung nach der ersten Kartenzahlung innerhalb von 90 Tagen),
--                    BBVA-Seite „Freunde werben“ (40 € für Code + Kartenzahlung in 90 Tagen). Neukunden-Regel und
--                    Sperrfrist stehen in keiner Quelle: leer.

insert into public.offers (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months,
  ref_limit, schufa, status, reviewed_at, cond_months, payout_months, keep_months, parts,
  fee, free_in, free_age, free_edu, fee_note,
  lock_never, lock_scope, lock_banks, product, payout_kind, payout_note, promo_code, open_via, source, checked_at)
select v.bank, v.amount, v.cond, 0, '', v.link, v.until::date, 18, 0, v.lock, 0, v.schufa, 'ok', now(),
  v.cm, v.pm::int, null, v.parts::jsonb, v.fee::numeric, null, null, false, v.fee_note,
  v.bank = 'PSD Bank RheinNeckarSaar', v.scope, v.lbanks, v.product, 'geld', v.note, v.code, v.via, v.src, '2026-12-05'
from (values
  ('Volkswagen Bank', 200,
   'Erstes Girokonto zusammen mit der kostenpflichtigen Volkswagen Visa Card (33 € im Jahr) eröffnen. In den ersten 6 Monaten in 3 aufeinanderfolgenden Monaten je mindestens 1.000 € in einer Summe eingehen lassen, nicht von eigenen Konten bei Volkswagen Bank oder Audi Bank.',
   'https://www.volkswagenbank.de/girokonto-kreditkarte/girokonto.html', '2026-12-30', 12, true, 6, null,
   '[{"t":"karte_ant","n":1,"txt":"Volkswagen Visa Card (33 € im Jahr), nicht die kostenlose Visa Card pur."},
     {"t":"geld","n":3,"mon":true,"folge":true,"min":1000,"bis_m":6,"txt":"Je in einer Summe. Eigene Konten bei Volkswagen Bank oder Audi Bank zählen nicht."}]',
   3.00, 'Die Volkswagen Visa Card kostet zusätzlich 33 € im Jahr.',
   'konto', 'Audi Bank', 'Erstes Volkswagen Girokonto mit Volkswagen Visa Card',
   'Vier Wochen nach dem dritten Geldeingang aufs Girokonto', null, null,
   'https://www.volkswagenbank.de/girokonto-kreditkarte/girokonto.html'),
  ('PSD Bank RheinNeckarSaar', 100,
   'Erstes PSD GiroKomfort-Konto bis 31.12.2026 eröffnen. Innerhalb von 3 Monaten der erste regelmäßige Gehaltseingang (auch Miete, Kindergeld, Rente oder Pension).',
   'https://www.psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html', '2026-12-31', 0, false, 3, null,
   '[{"t":"geld","n":1,"bis_m":3,"txt":"Gehalt, Miete, Kindergeld, Rente oder Pension; danach regelmäßig monatlich."}]',
   4.90, 'Bei Eröffnung bis 31.12.2026 im ersten Jahr kostenlos.',
   'konto', null, 'Erstes PSD GiroKomfort-Konto',
   'Innerhalb eines Monats nach dem ersten Gehaltseingang', null, null,
   'https://www.psd-rheinneckarsaar.de/produkte/girokonto-karten/girokonto/individuelles-girokonto.html'),
  ('BBVA', 40,
   'Girokonto online eröffnen und auf der letzten Antragsseite den Code BONUS eingeben. Innerhalb von 90 Tagen einmal mit der BBVA-Debitkarte zahlen. Angaben laut konto.org und Deal-Seiten, von der Bank nicht abrufbar; eine Sperrfrist für frühere Kunden nennt keine Quelle.',
   'https://www.bbva.de/', '2026-12-31', 0, false, 3, null,
   '[{"t":"karte","n":1,"bis_m":3,"txt":"Innerhalb von 90 Tagen, mit der BBVA-Debitkarte."}]',
   null, null,
   null, null, 'Girokonto',
   'Nach der ersten Kartenzahlung', 'BONUS', 'online',
   'https://www.konto.org/girokonto/girokonto-anbieter/bbva-girokonto/')
) as v(bank, amount, cond, link, until, lock, schufa, cm, pm, parts, fee, fee_note,
       scope, lbanks, product, note, code, via, src)
where not exists (
  select 1 from public.offers o where o.bank = v.bank and o.valid_until is not distinct from v.until::date
);

