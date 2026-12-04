-- Prüft die Push-Benachrichtigungen (0005). Jede Zeile "FEHLER" bedeutet ein Problem.
-- B und C werden Freunde, D ist fremd, E hat kein Gerät angemeldet.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'), ('00000000-0000-0000-0000-0000000000c1', 'c@x.de'),
  ('00000000-0000-0000-0000-0000000000d1', 'd@x.de'), ('00000000-0000-0000-0000-0000000000e1', 'e@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'), ('00000000-0000-0000-0000-0000000000c1', 'Cara', 'C'),
  ('00000000-0000-0000-0000-0000000000d1', 'Dora', 'D'), ('00000000-0000-0000-0000-0000000000e1', 'Emil', 'E');
insert into public.offers (bank, amount, cond, status) values ('Bank A', 100, 'x', 'ok');

create function pg_temp.id(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u || '1')::uuid
$$;
grant execute on function pg_temp.id(text) to anon, authenticated;
create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when u = '' then '' else pg_temp.id(u)::text end, false)::void
$$;
grant execute on function pg_temp.als(text) to anon, authenticated;

-- ---------- Geräte anmelden ----------
set role authenticated;
select pg_temp.als('b'); select public.push_subscribe('https://push.example/b', 'pb', 'ab');
select pg_temp.als('c'); select public.push_subscribe('https://push.example/c', 'pc', 'ac');
select pg_temp.als('d'); select public.push_subscribe('https://push.example/d', 'pd', 'ad');
select public.push_subscribe('http://unsicher.example/d', 'x', 'y');
select case when (select count(*) from public.push_subscriptions) = 1 then 'ok: Jeder sieht nur die eigenen Geräte' else 'FEHLER: fremde Geräte sichtbar' end;
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/x', pg_temp.id('b'), 'x', 'y');
select case when public.push_public_key() is null then 'ok: Öffentlicher Schlüssel abrufbar (noch leer)' else 'FEHLER: Schlüssel' end;
reset role;
select case when (select count(*) from public.push_subscriptions) = 3 then 'ok: Nur https-Adressen, kein direktes Schreiben' else 'FEHLER: Geräte-Anmeldung: ' || (select count(*) from public.push_subscriptions) end;

-- Warteschlange und Schlüssel sind für Nutzer gesperrt
set role authenticated;
select pg_temp.als('b');
select case when has_table_privilege('authenticated', 'public.push_queue', 'select') or has_table_privilege('authenticated', 'public.push_config', 'select')
  then 'FEHLER: Warteschlange oder Schlüssel lesbar' else 'ok: Warteschlange und Schlüssel nicht lesbar' end;
select case when has_function_privilege('authenticated', 'public.push_enqueue(uuid,text,text,text,text)', 'execute')
  or has_function_privilege('authenticated', 'public.push_due_reminders(date)', 'execute')
  then 'FEHLER: Nutzer können Push auslösen' else 'ok: Nutzer können keine Push-Nachrichten einreihen' end;

-- ---------- Freundschaft ----------
select public.request_friend(pg_temp.id('c'));
select pg_temp.als('e'); select public.request_friend(pg_temp.id('b'));
select pg_temp.als('c'); select public.respond_friend(pg_temp.id('b'), true);
reset role;
select case when exists (select 1 from public.push_queue where user_id = pg_temp.id('c') and title = 'Neue Freundschaftsanfrage' and body like 'Ben %')
  then 'ok: Anfrage benachrichtigt' else 'FEHLER: keine Anfrage-Benachrichtigung' end;
select case when exists (select 1 from public.push_queue where user_id = pg_temp.id('b') and title = 'Anfrage angenommen' and body like 'Cara %')
  then 'ok: Annahme benachrichtigt' else 'FEHLER: keine Annahme-Benachrichtigung' end;
select case when (select count(*) from public.push_queue where user_id = pg_temp.id('b') and title = 'Neue Freundschaftsanfrage') = 1
  and not exists (select 1 from public.push_queue where user_id = pg_temp.id('e'))
  then 'ok: Ohne Gerät keine Warteschlange' else 'FEHLER: Warteschlange ohne Gerät' end;
delete from public.push_queue;

-- ---------- Chat ----------
set role authenticated;
select pg_temp.als('b');
insert into public.messages (offer_id, scope, body) select id, 'friends', 'Frage von Ben' from public.offers where bank = 'Bank A';
insert into public.messages (offer_id, scope, body) select id, 'public', 'Öffentlich von Ben' from public.offers where bank = 'Bank A';
select pg_temp.als('d');
insert into public.messages (offer_id, scope, body) select id, 'public', 'Antwort von Dora' from public.offers where bank = 'Bank A';
insert into public.messages (offer_id, scope, body) select id, 'public', 'Noch eine von Dora' from public.offers where bank = 'Bank A';
select pg_temp.als('c');
insert into public.messages (offer_id, scope, body) select id, 'friends', 'Antwort von Cara' from public.offers where bank = 'Bank A';
reset role;
select case when exists (select 1 from public.push_queue where user_id = pg_temp.id('b') and title = 'Neue Antwort zu Bank A' and body = 'Cara: Antwort von Cara')
  then 'ok: Antwort im Freundeskreis benachrichtigt' else 'FEHLER: Freundeskreis-Antwort' end;
select case when (select count(*) from public.push_queue where user_id = pg_temp.id('b') and tag like 'chat:%:public:%') = 1
  then 'ok: Öffentlich benachrichtigt, höchstens einmal pro Stunde' else 'FEHLER: öffentliche Antwort' end;
select case when not exists (select 1 from public.push_queue where user_id in (pg_temp.id('c'), pg_temp.id('d')))
  then 'ok: Eigene Nachrichten lösen nichts aus' else 'FEHLER: eigene Nachricht benachrichtigt' end;
delete from public.push_queue;

-- Nicht-Freund schreibt in den Freundeskreis-Chat: B darf es nicht lesen, also keine Nachricht
select set_config('request.jwt.claim.sub', '', false);
insert into public.messages (offer_id, scope, user_id, body) select id, 'friends', pg_temp.id('d'), 'Fremd' from public.offers where bank = 'Bank A';
select case when not exists (select 1 from public.push_queue) then 'ok: Keine Benachrichtigung aus fremdem Freundeskreis' else 'FEHLER: Nachricht von Nicht-Freund' end;

-- ---------- Fristen ----------
insert into public.user_state (user_id, data) values
  (pg_temp.id('b'), '{"items":[
    {"id":"i1","bank":"ING","stage":1,"frist":"2026-12-05"},
    {"id":"i2","bank":"DKB","stage":0,"open":"2026-12-04"},
    {"id":"i3","bank":"N26","stage":2,"payout":"2026-12-04"},
    {"id":"i4","bank":"C24","stage":3,"cancel":"2026-12-04"},
    {"id":"i5","bank":"Später","stage":1,"frist":"2026-12-20"},
    {"id":"i6","bank":"Kaputt","stage":1,"frist":"kein Datum"},
    {"id":"i7","bank":"Fertig","stage":4}]}'::jsonb),
  (pg_temp.id('e'), '{"items":[{"id":"e1","bank":"ING","stage":1,"frist":"2026-12-04"}]}'::jsonb);
select case when public.push_due_reminders('2026-12-04') = 4 then 'ok: Fristen von heute und morgen erkannt' else 'FEHLER: Fristen' end;
select case when (select body from public.push_queue where tag like 'due:i1:%') = 'Morgen letzter Tag: Bedingungen erfüllen'
  and (select body from public.push_queue where tag like 'due:i2:%') = 'Heute letzter Tag: Kontoeröffnung abschließen'
  and (select title from public.push_queue where tag like 'due:i3:%') = 'N26'
  then 'ok: Erinnerungstexte' else 'FEHLER: Erinnerungstexte' end;
select public.push_due_reminders('2026-12-04');
select case when (select count(*) from public.push_queue) = 4 then 'ok: Zweiter Lauf am selben Tag doppelt nichts' else 'FEHLER: doppelte Erinnerung' end;

-- Konto löschen entfernt Geräte und Warteschlange
set role authenticated;
select pg_temp.als('b');
select public.delete_my_account();
reset role;
select case when not exists (select 1 from public.push_subscriptions where user_id = pg_temp.id('b')) and not exists (select 1 from public.push_queue where user_id = pg_temp.id('b'))
  then 'ok: Konto löschen entfernt Geräte und Benachrichtigungen' else 'FEHLER: Push-Daten nach Löschen' end;

-- ---------- Schnittstelle der Edge Function ----------
insert into public.push_queue (user_id, tag, title, body) values (pg_temp.id('c'), 't1', 'Hallo', 'Test');
set role anon;
select public.push_take('falsch');
select public.push_set_keys('falsch', 'X', 'Y');
reset role;
select case when (select sent_at from public.push_queue where tag = 't1') is null and (select public_key from public.push_config) is null
  then 'ok: Ohne richtiges Kennwort kein Zugriff' else 'FEHLER: Schnittstelle ohne Kennwort' end;
select set_config('test.key', (select cron_key from public.push_config), false);
set role anon;
select public.push_set_keys(current_setting('test.key'), 'PUB', 'PRIV');
select public.push_set_keys(current_setting('test.key'), 'NEU', 'NEU');
select case when (r -> 'items' -> 0 ->> 'title') = 'Hallo' and (r ->> 'private_key') = 'PRIV'
  and (r -> 'items' -> 0 -> 'subs' -> 0 ->> 'endpoint') = 'https://push.example/c'
  then 'ok: Function holt Nachricht samt Gerät, Schlüssel nur einmal setzbar' else 'FEHLER: push_take ' || r::text end
from (select public.push_take(current_setting('test.key')) r) x;
select case when jsonb_array_length(public.push_take(current_setting('test.key')) -> 'items') = 0 then 'ok: Nichts wird doppelt verschickt' else 'FEHLER: doppelt' end;
select public.push_gone(current_setting('test.key'), array['https://push.example/c']);
reset role;
select case when not exists (select 1 from public.push_subscriptions where user_id = pg_temp.id('c')) then 'ok: Abgemeldete Geräte werden entfernt' else 'FEHLER: push_gone' end;
set role authenticated;
select pg_temp.als('c');
select case when public.push_public_key() = 'PUB' then 'ok: App bekommt nur den öffentlichen Schlüssel' else 'FEHLER: öffentlicher Schlüssel' end;
reset role;

-- ---------- Fristen je Aktion (0006) ----------
set role authenticated;
select pg_temp.als('c');
insert into public.offers (bank, amount, cond, cond_months, payout_date, keep_months) values ('Fristbank', 50, 'x', 4, '2027-05-31', 0);
insert into public.offers (bank, amount, cond, cond_months) values ('Unsinn', 50, 'x', 999);
reset role;
select case when (select keep_months from public.offers where bank = 'Fristbank') = 0 and (select status from public.offers where bank = 'Fristbank') = 'review'
  and not exists (select 1 from public.offers where bank = 'Unsinn')
  then 'ok: Fristen lassen sich mit melden, unsinnige Werte werden abgelehnt' else 'FEHLER: Fristen-Spalten' end;
