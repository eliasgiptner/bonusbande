-- Prämio · Schritt 2: Community
-- Freunde, Ranking, Aktionen-Pool mit Admin-Freigabe, Tagesgeld-Zinsen,
-- Werbelinks, Hilfe-Chat und Nachrichten an den Admin.
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Setzt 0001_konten_und_sync.sql voraus. Kann gefahrlos mehrfach ausgeführt werden.
--
-- Grundsätze:
--  * Jede Tabelle hat Zugriffsregeln (Row Level Security). Ohne passende Regel: kein Zugriff.
--  * Wer etwas schreibt, wird von der Datenbank selbst eingetragen (default auth.uid()),
--    nicht von der App. So kann sich niemand als jemand anderes ausgeben.
--  * Längen und Wertebereiche werden in der Datenbank geprüft, nicht nur in der App.
--  * Schreib-Bremsen (Rate-Limits) gegen Spam.
--  * Funktionen mit erweiterten Rechten (security definer) prüfen selbst, wer fragt,
--    und haben einen festen search_path.

-- ===============================================================
-- Hilfsfunktionen
-- ===============================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.berlin_month_start() returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('month', now() at time zone 'Europe/Berlin')) at time zone 'Europe/Berlin'
$$;

-- ===============================================================
-- Freundschaften: Anfrage -> Annahme. Erst dann seht ihr euch.
-- Geschrieben wird nur über die Funktionen unten.
-- ===============================================================
create table if not exists public.friendships (
  requester   uuid not null references auth.users (id) on delete cascade,
  addressee   uuid not null references auth.users (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair
  on public.friendships (least(requester, addressee), greatest(requester, addressee));

alter table public.friendships enable row level security;
drop policy if exists "Freunde: eigene sehen" on public.friendships;
create policy "Freunde: eigene sehen" on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  )
$$;

create or replace function public.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.are_friends(auth.uid(), other)
$$;

-- Anfrage stellen. Hat die andere Person schon angefragt, seid ihr sofort befreundet.
create or replace function public.request_friend(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  existing text;
begin
  if me is null then raise exception 'nicht angemeldet'; end if;
  if target is null or target = me then raise exception 'ungültige Person'; end if;
  if not exists (select 1 from public.profiles where id = target) then raise exception 'Person nicht gefunden'; end if;

  update public.friendships set status = 'accepted'
    where requester = target and addressee = me and status = 'pending';
  if found then return 'accepted'; end if;

  select status into existing from public.friendships
    where (requester = me and addressee = target) or (requester = target and addressee = me);
  if existing is not null then return existing; end if;

  if (select count(*) from public.friendships where requester = me and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Zu viele Anfragen. Bitte warte etwas.';
  end if;

  insert into public.friendships (requester, addressee) values (me, target);
  return 'pending';
end $$;

create or replace function public.respond_friend(from_user uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if accept then
    update public.friendships set status = 'accepted'
      where requester = from_user and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships
      where requester = from_user and addressee = auth.uid() and status = 'pending';
  end if;
end $$;

-- Entfolgen oder eigene Anfrage zurückziehen.
create or replace function public.remove_friend(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  delete from public.friendships
    where (requester = auth.uid() and addressee = other) or (requester = other and addressee = auth.uid());
end $$;

-- ===============================================================
-- Für Freunde sichtbar: wie viel jemand als Geld-Partner vorstrecken kann (freiwillig).
-- ===============================================================
create table if not exists public.friend_info (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  liq         integer not null default 0 check (liq between 0 and 10000000),
  updated_at  timestamptz not null default now()
);
alter table public.friend_info enable row level security;
drop policy if exists "Freundes-Info: eigene und von Freunden" on public.friend_info;
create policy "Freundes-Info: eigene und von Freunden" on public.friend_info
  for select to authenticated using (user_id = auth.uid() or public.is_friend(user_id));
drop policy if exists "Freundes-Info: eigene schreiben" on public.friend_info;
create policy "Freundes-Info: eigene schreiben" on public.friend_info
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.friend_info from anon, authenticated;
grant select, insert, update, delete on public.friend_info to authenticated;

-- ===============================================================
-- Aktionen-Pool. Jeder kann melden, ein Admin gibt frei.
-- Freigegebene Aktionen sind öffentlich (auch ohne Konto).
-- ===============================================================
create table if not exists public.offers (
  id           uuid primary key default gen_random_uuid(),
  bank         text not null check (char_length(btrim(bank)) between 1 and 60),
  amount       integer not null default 0 check (amount between 0 and 100000),
  cond         text not null check (char_length(btrim(cond)) between 1 and 500),
  steps        integer not null default 0 check (steps between 0 and 100),
  step_unit    text not null default '' check (char_length(step_unit) <= 40),
  link         text not null default '' check (link = '' or (link ~* '^https?://[^[:space:]"''<>]+$' and char_length(link) <= 500)),
  valid_until  date,
  min_age      integer not null default 18 check (min_age between 0 and 120),
  max_age      integer not null default 0 check (max_age between 0 and 120),
  lock_months  integer not null default 12 check (lock_months between 0 and 120),
  ref_limit    integer not null default 0 check (ref_limit between 0 and 1000),
  schufa       boolean not null default false,
  status       text not null default 'review' check (status in ('review', 'ok', 'rejected', 'archived')),
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
create index if not exists offers_status on public.offers (status);

alter table public.offers enable row level security;
drop policy if exists "Pool: freigegebene für alle" on public.offers;
create policy "Pool: freigegebene für alle" on public.offers
  for select to anon, authenticated
  using (status = 'ok' or created_by = auth.uid() or public.is_admin());
drop policy if exists "Pool: melden" on public.offers;
create policy "Pool: melden" on public.offers
  for insert to authenticated
  with check (created_by = auth.uid() and (status = 'review' or public.is_admin()));
drop policy if exists "Pool: Admin ändert" on public.offers;
create policy "Pool: Admin ändert" on public.offers
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Pool: Admin löscht" on public.offers;
create policy "Pool: Admin löscht" on public.offers
  for delete to authenticated using (public.is_admin());

revoke all on public.offers from anon, authenticated;
grant select on public.offers to anon, authenticated;
grant insert (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months, ref_limit, schufa, status)
  on public.offers to authenticated;
grant update (bank, amount, cond, steps, step_unit, link, valid_until, min_age, max_age, lock_months, ref_limit, schufa, status)
  on public.offers to authenticated;
grant delete on public.offers to authenticated;

create or replace function public.offers_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
    -- Über die App (angemeldet, kein Admin) landet jede Meldung in der Prüfung.
    -- Direkt im SQL-Editor (ohne angemeldete Person) darf der Status gesetzt werden.
    if auth.uid() is not null and not public.is_admin() then
      new.status := 'review';
      if (select count(*) from public.offers where created_by = auth.uid() and created_at > now() - interval '1 day') >= 10 then
        raise exception 'Du hast heute schon viele Aktionen gemeldet. Bitte morgen weiter.';
      end if;
    end if;
    if new.status <> 'review' then new.reviewed_at := now(); end if;
  else
    -- created_by/created_at sind über die API ohnehin nicht änderbar (Spaltenrechte).
    -- Hier nicht festhalten, sonst klappt "on delete set null" beim Konto-Löschen nicht.
    if new.status is distinct from old.status then new.reviewed_at := now(); end if;
  end if;
  new.bank := btrim(new.bank);
  new.cond := btrim(new.cond);
  new.link := btrim(new.link);
  return new;
end $$;
drop trigger if exists offers_guard on public.offers;
create trigger offers_guard before insert or update on public.offers
  for each row execute function public.offers_guard();

-- ===============================================================
-- Tagesgeld-Zinsen fürs Zinshopping. Nur Admins pflegen, alle lesen.
-- ===============================================================
create table if not exists public.rates (
  id          uuid primary key default gen_random_uuid(),
  bank        text not null check (char_length(btrim(bank)) between 1 and 60),
  rate        numeric(5, 2) not null check (rate between 0 and 20),
  months      integer not null default 0 check (months between 0 and 60),
  rate_after  numeric(5, 2) not null default 0 check (rate_after between 0 and 20),
  max_amount  integer not null default 0 check (max_amount between 0 and 100000000),
  updated_at  timestamptz not null default now()
);
alter table public.rates enable row level security;
drop policy if exists "Zinsen: alle lesen" on public.rates;
create policy "Zinsen: alle lesen" on public.rates for select to anon, authenticated using (true);
drop policy if exists "Zinsen: Admin pflegt" on public.rates;
create policy "Zinsen: Admin pflegt" on public.rates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.rates from anon, authenticated;
grant select on public.rates to anon, authenticated;
grant insert, update, delete on public.rates to authenticated;
drop trigger if exists rates_touch on public.rates;
create trigger rates_touch before update on public.rates
  for each row execute function public.touch_updated_at();

-- ===============================================================
-- "Geschafft": wer welche Aktion abgeschlossen hat. Freunde sehen das,
-- daraus entstehen Ranking-Punkte und die Liste "Freunde, die helfen können".
-- ===============================================================
create table if not exists public.completions (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  offer_id      uuid not null references public.offers (id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (user_id, offer_id)
);
alter table public.completions enable row level security;
drop policy if exists "Geschafft: eigene und von Freunden" on public.completions;
create policy "Geschafft: eigene und von Freunden" on public.completions
  for select to authenticated using (user_id = auth.uid() or public.is_friend(user_id));
drop policy if exists "Geschafft: eigene eintragen" on public.completions;
create policy "Geschafft: eigene eintragen" on public.completions
  for insert to authenticated with check (user_id = auth.uid()
    and exists (select 1 from public.offers o where o.id = offer_id and o.status = 'ok'));
drop policy if exists "Geschafft: eigene löschen" on public.completions;
create policy "Geschafft: eigene löschen" on public.completions
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.completions from anon, authenticated;
grant select, delete on public.completions to authenticated;
grant insert (offer_id) on public.completions to authenticated;

-- Wie viele haben eine Aktion insgesamt geschafft (ohne zu verraten, wer).
create or replace function public.offer_done_count(p_offer uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.completions where offer_id = p_offer
$$;

-- ===============================================================
-- Werbelinks. Teilen darf nur, wer die Aktion selbst geschafft hat.
-- Sichtbar für Freunde. Links von Admins (App-Entwickler) sehen alle.
-- ===============================================================
create table if not exists public.ref_links (
  id          uuid primary key default gen_random_uuid(),
  offer_id    uuid not null references public.offers (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code        text not null check (char_length(btrim(code)) between 1 and 300),
  created_at  timestamptz not null default now(),
  unique (offer_id, user_id)
);
alter table public.ref_links enable row level security;

create or replace function public.is_admin_user(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = u), false)
$$;

drop policy if exists "Werbelinks: eigene, Freunde, Entwickler" on public.ref_links;
create policy "Werbelinks: eigene, Freunde, Entwickler" on public.ref_links
  for select to authenticated
  using (user_id = auth.uid() or public.is_friend(user_id) or public.is_admin_user(user_id));
drop policy if exists "Werbelinks: teilen nach Erfolg" on public.ref_links;
create policy "Werbelinks: teilen nach Erfolg" on public.ref_links
  for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.completions c where c.user_id = auth.uid() and c.offer_id = ref_links.offer_id));
drop policy if exists "Werbelinks: eigene ändern" on public.ref_links;
create policy "Werbelinks: eigene ändern" on public.ref_links
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Werbelinks: eigene löschen" on public.ref_links;
create policy "Werbelinks: eigene löschen" on public.ref_links
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.ref_links from anon, authenticated;
grant select, delete on public.ref_links to authenticated;
grant insert (offer_id, code) on public.ref_links to authenticated;
grant update (code) on public.ref_links to authenticated;

-- Wer über welchen Link wirbt. Jede Person höchstens ein Werber pro Aktion.
create table if not exists public.ref_uses (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  offer_id    uuid not null references public.offers (id) on delete cascade,
  ref_id      uuid not null references public.ref_links (id) on delete cascade,
  status      text not null default 'started' check (status in ('started', 'done')),
  created_at  timestamptz not null default now(),
  primary key (user_id, offer_id)
);
alter table public.ref_uses enable row level security;

-- Ist bei diesem Link noch ein Platz frei (Werbelimit der Aktion)?
create or replace function public.ref_has_space(p_ref uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(o.ref_limit = 0
           or (select count(*) from public.ref_uses u where u.ref_id = l.id and u.user_id <> auth.uid()) < o.ref_limit, false)
  from public.ref_links l join public.offers o on o.id = l.offer_id
  where l.id = p_ref
$$;

-- Darf ich diesen Link nutzen? Er muss zur Aktion passen, von einem Freund oder
-- Entwickler stammen, nicht mein eigener sein und noch Platz haben.
create or replace function public.ref_usable(p_ref uuid, p_offer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ref_links l
    where l.id = p_ref and l.offer_id = p_offer and l.user_id <> auth.uid()
      and (public.is_friend(l.user_id) or public.is_admin_user(l.user_id))
  ) and public.ref_has_space(p_ref)
$$;

drop policy if exists "Geworben: eigene sehen" on public.ref_uses;
create policy "Geworben: eigene sehen" on public.ref_uses
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Geworben: eintragen" on public.ref_uses;
-- "done" (zählt beim Werber als Erfolg) nur, wenn ich die Aktion wirklich als geschafft gemeldet habe.
create policy "Geworben: eintragen" on public.ref_uses
  for insert to authenticated with check (user_id = auth.uid() and public.ref_usable(ref_id, offer_id)
    and (status = 'started' or exists (select 1 from public.completions c where c.user_id = auth.uid() and c.offer_id = ref_uses.offer_id)));
drop policy if exists "Geworben: ändern" on public.ref_uses;
create policy "Geworben: ändern" on public.ref_uses
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.ref_usable(ref_id, offer_id)
    and (status = 'started' or exists (select 1 from public.completions c where c.user_id = auth.uid() and c.offer_id = ref_uses.offer_id)));
drop policy if exists "Geworben: löschen" on public.ref_uses;
create policy "Geworben: löschen" on public.ref_uses
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.ref_uses from anon, authenticated;
grant select, delete on public.ref_uses to authenticated;
grant insert (offer_id, ref_id, status) on public.ref_uses to authenticated;
grant update (ref_id, status) on public.ref_uses to authenticated;

-- Werber-Auswahl für eine Aktion: sichtbare Links mit belegten Plätzen und Erfolgen.
create or replace function public.ref_choices(p_offer uuid)
returns table (ref_id uuid, user_id uuid, code text, used integer, done integer, is_dev boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.user_id, l.code,
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id),
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id and u.status = 'done'),
         public.is_admin_user(l.user_id)
  from public.ref_links l
  where auth.uid() is not null and l.offer_id = p_offer
    and (l.user_id = auth.uid() or public.is_friend(l.user_id) or public.is_admin_user(l.user_id))
$$;

-- ===============================================================
-- Hilfe-Chat je Aktion: im Freundeskreis oder öffentlich.
-- ===============================================================
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  offer_id    uuid not null references public.offers (id) on delete cascade,
  scope       text not null check (scope in ('friends', 'public')),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists messages_offer on public.messages (offer_id, created_at);
alter table public.messages enable row level security;
drop policy if exists "Chat: lesen" on public.messages;
create policy "Chat: lesen" on public.messages
  for select to authenticated
  using (scope = 'public' or user_id = auth.uid() or public.is_friend(user_id));
drop policy if exists "Chat: schreiben" on public.messages;
create policy "Chat: schreiben" on public.messages
  for insert to authenticated with check (user_id = auth.uid()
    and exists (select 1 from public.offers o where o.id = offer_id and o.status = 'ok'));
drop policy if exists "Chat: eigene oder Admin löschen" on public.messages;
create policy "Chat: eigene oder Admin löschen" on public.messages
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.messages from anon, authenticated;
grant select, delete on public.messages to authenticated;
grant insert (offer_id, scope, body) on public.messages to authenticated;

create or replace function public.messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  new.body := btrim(new.body);
  if (select count(*) from public.messages where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Du schreibst gerade sehr viel. Bitte warte ein paar Minuten.';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages
  for each row execute function public.messages_guard();

-- "Hat mir geholfen": gibt der schreibenden Person Ranking-Punkte.
create table if not exists public.message_thanks (
  message_id  uuid not null references public.messages (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_thanks enable row level security;
drop policy if exists "Danke: eigene sehen" on public.message_thanks;
create policy "Danke: eigene sehen" on public.message_thanks
  for select to authenticated using (user_id = auth.uid());
-- Nur für Nachrichten, die ich sehen darf, und nicht für eigene.
drop policy if exists "Danke: sagen" on public.message_thanks;
create policy "Danke: sagen" on public.message_thanks
  for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.messages m where m.id = message_id and m.user_id <> auth.uid()));
revoke all on public.message_thanks from anon, authenticated;
grant select on public.message_thanks to authenticated;
grant insert (message_id) on public.message_thanks to authenticated;

-- ===============================================================
-- Nachrichten an den Admin (Fehler melden, Feedback, Meldungen).
-- ===============================================================
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid default auth.uid() references auth.users (id) on delete set null,
  offer_id    uuid references public.offers (id) on delete set null,
  category    text not null check (char_length(category) between 1 and 80),
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  done        boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.reports enable row level security;
drop policy if exists "Meldungen: eigene oder Admin" on public.reports;
create policy "Meldungen: eigene oder Admin" on public.reports
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "Meldungen: senden" on public.reports;
create policy "Meldungen: senden" on public.reports
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Meldungen: Admin erledigt" on public.reports;
create policy "Meldungen: Admin erledigt" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (offer_id, category, body) on public.reports to authenticated;
grant update (done) on public.reports to authenticated;

create or replace function public.reports_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.done := false;
  new.created_at := now();
  if (select count(*) from public.reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Du hast heute schon viele Nachrichten geschickt. Bitte morgen weiter.';
  end if;
  return new;
end $$;
drop trigger if exists reports_guard on public.reports;
create trigger reports_guard before insert on public.reports
  for each row execute function public.reports_guard();

-- ===============================================================
-- Leute: Suche, Freundesliste, Ranking
-- ===============================================================
-- Namen suchen (mindestens 2 Zeichen, höchstens 20 Treffer).
create or replace function public.search_people(q text)
returns table (id uuid, first_name text, last_name text, color text, is_admin boolean, rel text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.color, p.is_admin,
    case
      when f.status = 'accepted' then 'friend'
      when f.requester = auth.uid() then 'outgoing'
      when f.addressee = auth.uid() then 'incoming'
      else 'none'
    end
  from public.profiles p
  left join public.friendships f
    on (f.requester = auth.uid() and f.addressee = p.id) or (f.addressee = auth.uid() and f.requester = p.id)
  where auth.uid() is not null
    and p.id <> auth.uid()
    and char_length(btrim(coalesce(q, ''))) >= 2
    and (p.first_name || ' ' || p.last_name) ilike '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by p.is_admin desc, p.first_name, p.last_name
  limit 20
$$;

-- Meine Freunde, Anfragen an mich und meine offenen Anfragen.
create or replace function public.my_people()
returns table (id uuid, first_name text, last_name text, color text, is_admin boolean, rel text, liq integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name, p.color, p.is_admin,
    case when f.status = 'accepted' then 'friend' when f.requester = auth.uid() then 'outgoing' else 'incoming' end,
    case when f.status = 'accepted' then (select i.liq from public.friend_info i where i.user_id = p.id) end
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where auth.uid() is not null and auth.uid() in (f.requester, f.addressee)
$$;

-- Ranking des laufenden Monats: ich und meine Freunde.
-- Punkte: geschafft 3, geholfen ("Hat mir geholfen") 2, gemeldete und freigegebene Aktion 3, Chat-Beitrag 1.
create or replace function public.friends_ranking()
returns table (id uuid, first_name text, last_name text, color text, is_admin boolean,
               done integer, helped integer, added integer, active integer, score integer)
language sql stable security definer set search_path = '' as $$
  with people as (
    select auth.uid() as uid where auth.uid() is not null
    union
    select case when f.requester = auth.uid() then f.addressee else f.requester end
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester, f.addressee)
  ), m as (select public.berlin_month_start() as start),
  stats as (
    select pe.uid,
      (select count(*)::int from public.completions c, m where c.user_id = pe.uid and c.completed_at >= m.start) as done,
      (select count(*)::int from public.message_thanks t join public.messages ms on ms.id = t.message_id, m
         where ms.user_id = pe.uid and t.created_at >= m.start) as helped,
      -- Admins geben ihre eigenen Meldungen selbst frei, dafür gibt es keine Punkte.
      case when public.is_admin_user(pe.uid) then 0 else
        (select count(*)::int from public.offers o, m where o.created_by = pe.uid and o.status = 'ok' and o.reviewed_at >= m.start) end as added,
      (select count(*)::int from public.messages ms, m where ms.user_id = pe.uid and ms.created_at >= m.start) as active
    from people pe
  )
  select p.id, p.first_name, p.last_name, p.color, p.is_admin, s.done, s.helped, s.added, s.active,
         (3 * s.done + 2 * s.helped + 3 * s.added + s.active)
  from stats s join public.profiles p on p.id = s.uid
  order by 10 desc, p.first_name
$$;

-- ===============================================================
-- Rechte für die Funktionen: nur angemeldete Nutzer.
-- ===============================================================
revoke all on function public.request_friend(uuid) from public, anon;
revoke all on function public.respond_friend(uuid, boolean) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.search_people(text) from public, anon;
revoke all on function public.my_people() from public, anon;
revoke all on function public.friends_ranking() from public, anon;
revoke all on function public.ref_choices(uuid) from public, anon;
revoke all on function public.offer_done_count(uuid) from public, anon;
revoke all on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.request_friend(uuid) to authenticated;
grant execute on function public.respond_friend(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.search_people(text) to authenticated;
grant execute on function public.my_people() to authenticated;
grant execute on function public.friends_ranking() to authenticated;
grant execute on function public.ref_choices(uuid) to authenticated;
grant execute on function public.offer_done_count(uuid) to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
-- Diese Hilfsfunktionen werden in Zugriffsregeln genutzt und brauchen Ausführungsrecht.
revoke all on function public.is_friend(uuid) from public, anon;
revoke all on function public.is_admin_user(uuid) from public, anon;
revoke all on function public.ref_has_space(uuid) from public, anon;
revoke all on function public.ref_usable(uuid, uuid) from public, anon;
revoke all on function public.offers_guard() from public, anon, authenticated;
revoke all on function public.messages_guard() from public, anon, authenticated;
revoke all on function public.reports_guard() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_friend(uuid) to authenticated;
grant execute on function public.is_admin_user(uuid) to authenticated;
grant execute on function public.ref_has_space(uuid) to authenticated;
grant execute on function public.ref_usable(uuid, uuid) to authenticated;

-- Supabase-API (PostgREST) über die neuen Tabellen informieren.
notify pgrst, 'reload schema';
