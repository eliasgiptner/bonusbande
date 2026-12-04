-- Prämio · Push-Benachrichtigungen aufs Handy
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- So funktioniert es:
--  1. Das Handy meldet sich an (Einstellungen → Benachrichtigungen) und speichert
--     seine Push-Adresse in push_subscriptions.
--  2. Ereignisse (Freundschaftsanfrage, Antwort im Chat, Frist) landen als Zeile in push_queue.
--  3. Die Edge Function "push" (supabase/functions/push) verschickt die Warteschlange.
--     pg_cron stößt sie jede Minute an, wenn etwas wartet (supabase/daten/push_zeitplan.sql).
--
-- Die Schlüssel für Web-Push (VAPID) erzeugt die Edge Function beim ersten Lauf selbst
-- und legt sie in push_config ab. Die Function braucht KEINEN geheimen service_role-Schlüssel:
-- Sie holt ihre Arbeit über push_take() usw., und die verlangen das zufällige cron_key,
-- das nur die Datenbank selbst kennt und pg_cron mitschickt.

-- ---------------------------------------------------------------
-- Einstellungen: VAPID-Schlüssel und das Kennwort, mit dem pg_cron die Function aufruft.
-- Nur der Server (service_role) darf das lesen. Die App bekommt per push_public_key()
-- ausschließlich den öffentlichen Schlüssel.
-- ---------------------------------------------------------------
create table if not exists public.push_config (
  id           int primary key default 1 check (id = 1),
  public_key   text,
  private_key  text,
  cron_key     text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at   timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select public_key from public.push_config where id = 1
$$;
revoke all on function public.push_public_key() from public, anon;
grant execute on function public.push_public_key() to authenticated;

-- ---------------------------------------------------------------
-- Push-Adressen der Geräte. Jede Person sieht und ändert nur ihre eigenen.
-- ---------------------------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint    text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "Push: eigene sehen" on public.push_subscriptions;
create policy "Push: eigene sehen" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Push: eigene löschen" on public.push_subscriptions;
create policy "Push: eigene löschen" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- Gerät anmelden. Gehörte die Adresse vorher einem anderen Konto (gleiches Handy,
-- neu angemeldet), wechselt sie zum jetzigen Konto.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if (select count(*) from public.push_subscriptions where user_id = auth.uid()) >= 10
     and not exists (select 1 from public.push_subscriptions where endpoint = p_endpoint) then
    raise exception 'Zu viele Geräte. Melde zuerst ein altes Gerät ab.';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
    values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.push_subscribe(text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;

-- ---------------------------------------------------------------
-- Warteschlange. Nur Trigger (security definer) schreiben hinein, nur der Server liest.
-- tag verhindert doppelte Nachrichten für dasselbe Ereignis.
-- ---------------------------------------------------------------
create table if not exists public.push_queue (
  id          bigserial primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  tag         text not null,
  title       text not null,
  body        text not null default '',
  url         text not null default '/',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (user_id, tag)
);
create index if not exists push_queue_open on public.push_queue (created_at) where sent_at is null;
alter table public.push_queue enable row level security;
revoke all on public.push_queue from anon, authenticated;

-- Nur einreihen, wenn die Person überhaupt ein Gerät angemeldet hat.
create or replace function public.push_enqueue(p_user uuid, p_tag text, p_title text, p_body text, p_url text default '/')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from public.push_subscriptions where user_id = p_user) then return; end if;
  insert into public.push_queue (user_id, tag, title, body, url)
    values (p_user, left(p_tag, 200), left(p_title, 120), left(coalesce(p_body, ''), 240), coalesce(p_url, '/'))
    on conflict (user_id, tag) do nothing;
end $$;
revoke all on function public.push_enqueue(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.push_first_name(u uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(first_name), ''), 'Jemand') from public.profiles where id = u
$$;
revoke all on function public.push_first_name(uuid) from public, anon, authenticated;

-- Freundschaftsanfrage und angenommene Anfrage
create or replace function public.push_on_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.push_enqueue(new.addressee, 'friend-req:' || new.requester,
      'Neue Freundschaftsanfrage', public.push_first_name(new.requester) || ' möchte mit dir befreundet sein.', '/?tab=com');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public.push_enqueue(new.requester, 'friend-ok:' || new.addressee,
      'Anfrage angenommen', public.push_first_name(new.addressee) || ' ist jetzt mit dir befreundet.', '/?tab=com');
  end if;
  return null;
end $$;
drop trigger if exists push_friendship on public.friendships;
create trigger push_friendship after insert or update of status on public.friendships
  for each row execute function public.push_on_friendship();

-- Neue Nachricht im Hilfe-Chat: an alle, die im selben Chat schon geschrieben haben
-- und die Nachricht auch lesen dürfen (Freundeskreis: nur Freunde).
-- Höchstens eine Benachrichtigung pro Chat und Stunde, damit es nicht nervt.
create or replace function public.push_on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  topic text;
begin
  select bank into topic from public.offers where id = new.offer_id;
  for r in
    select distinct m.user_id from public.messages m
    where m.offer_id is not distinct from new.offer_id and m.scope = new.scope
      and m.user_id <> new.user_id
      and (new.scope = 'public' or public.are_friends(m.user_id, new.user_id))
  loop
    perform public.push_enqueue(r.user_id,
      'chat:' || coalesce(new.offer_id::text, 'other') || ':' || new.scope || ':' || to_char(new.created_at at time zone 'Europe/Berlin', 'YYYYMMDDHH24'),
      'Neue Antwort' || coalesce(' zu ' || topic, ''),
      public.push_first_name(new.user_id) || ': ' || left(new.body, 140),
      '/?tab=com');
  end loop;
  return null;
end $$;
drop trigger if exists push_message on public.messages;
create trigger push_message after insert on public.messages
  for each row execute function public.push_on_message();

-- ---------------------------------------------------------------
-- Fristen: Einmal am Tag (pg_cron) aus den gespeicherten Aktionen.
--  Stufe 0/1: einen Tag vorher und am letzten Tag erinnern.
--  Stufe 2: am Tag, an dem die Prämie erwartet wird.
--  Stufe 3: am Tag, ab dem man kündigen kann.
-- ---------------------------------------------------------------
create or replace function public.push_due_reminders(p_today date default (now() at time zone 'Europe/Berlin')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  d date;
  t text;
  b text;
begin
  for r in
    select s.user_id, it.value as a
    from public.user_state s
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data -> 'items') = 'array' then s.data -> 'items' else '[]'::jsonb end) it
    where exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
  loop
    begin
      d := null; t := null;
      b := coalesce(nullif(left(r.a ->> 'bank', 60), ''), 'Deine Aktion');
      case r.a ->> 'stage'
        when '0' then d := (r.a ->> 'open')::date;
          if d = p_today then t := 'Heute letzter Tag: Kontoeröffnung abschließen';
          elsif d = p_today + 1 then t := 'Morgen letzter Tag: Kontoeröffnung abschließen'; end if;
        when '1' then d := (r.a ->> 'frist')::date;
          if d = p_today then t := 'Heute letzter Tag: Bedingungen erfüllen';
          elsif d = p_today + 1 then t := 'Morgen letzter Tag: Bedingungen erfüllen'; end if;
        when '2' then d := (r.a ->> 'payout')::date;
          if d = p_today then t := 'Prüfe, ob die Prämie da ist'; end if;
        when '3' then d := (r.a ->> 'cancel')::date;
          if d = p_today then t := 'Ab heute kannst du kündigen'; end if;
        else null;
      end case;
    exception when others then t := null;  -- kaputtes Datum: überspringen
    end;
    if t is not null then
      perform public.push_enqueue(r.user_id,
        'due:' || coalesce(r.a ->> 'id', b) || ':' || (r.a ->> 'stage') || ':' || p_today,
        b, t, '/?tab=cal');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.push_due_reminders(date) from public, anon, authenticated;

-- Alte, verschickte Einträge aufräumen (läuft mit der Erinnerung am Morgen)
create or replace function public.push_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.push_queue where created_at < now() - interval '30 days';
$$;
revoke all on function public.push_cleanup() from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Schnittstelle für die Edge Function. Ohne richtiges cron_key passiert nichts.
-- ---------------------------------------------------------------
create or replace function public.push_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_key is not null and exists (select 1 from public.push_config where id = 1 and cron_key = p_key)
$$;
revoke all on function public.push_key_ok(text) from public, anon, authenticated;

-- VAPID-Schlüssel einmalig ablegen (die Function erzeugt sie beim ersten Lauf)
create or replace function public.push_set_keys(p_key text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_key_ok(p_key) then raise exception 'nicht erlaubt'; end if;
  update public.push_config set public_key = p_public, private_key = p_private
    where id = 1 and public_key is null;
end $$;

-- Offene Nachrichten holen und sofort als verschickt markieren (so geht nichts doppelt raus,
-- auch wenn zwei Läufe gleichzeitig starten). Zu alte Nachrichten (> 1 Tag) verfallen.
create or replace function public.push_take(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  res jsonb;
begin
  if not public.push_key_ok(p_key) then raise exception 'nicht erlaubt'; end if;
  with picked as (
    select q.id from public.push_queue q
    where q.sent_at is null and q.created_at > now() - interval '1 day'
    order by q.id limit 300 for update skip locked
  ), done as (
    update public.push_queue q set sent_at = now() from picked where q.id = picked.id
    returning q.*
  )
  select jsonb_build_object(
    'public_key', (select public_key from public.push_config where id = 1),
    'private_key', (select private_key from public.push_config where id = 1),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'tag', d.tag, 'title', d.title, 'body', d.body, 'url', d.url,
      'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
               from public.push_subscriptions s where s.user_id = d.user_id))), '[]'::jsonb))
  into res from done d;
  return res;
end $$;

-- Geräte, die der Push-Dienst nicht mehr kennt (abgemeldet, App gelöscht), entfernen
create or replace function public.push_gone(p_key text, p_endpoints text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_key_ok(p_key) then raise exception 'nicht erlaubt'; end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end $$;

revoke all on function public.push_set_keys(text, text, text) from public, authenticated;
revoke all on function public.push_take(text) from public, authenticated;
revoke all on function public.push_gone(text, text[]) from public, authenticated;
grant execute on function public.push_set_keys(text, text, text) to anon;
grant execute on function public.push_take(text) to anon;
grant execute on function public.push_gone(text, text[]) to anon;
