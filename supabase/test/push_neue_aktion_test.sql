-- Prüft die Push-Nachricht ans Prämio-Team bei neuen Aktionen (0015). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A und F sind Admins (A mit Gerät, F ohne), B reicht ein und hat ein Gerät.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1', 'a@x.de'), ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'),
  ('00000000-0000-0000-0000-0000000000f1', 'f@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Anna', 'Admin'), ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'),
  ('00000000-0000-0000-0000-0000000000f1', 'Fritz', 'F');
update public.profiles set is_admin = true where first_name in ('Anna', 'Fritz');
create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u || '1', false)::void $$;
grant execute on function pg_temp.als(text) to authenticated;

set role authenticated;
select pg_temp.als('a'); select public.push_subscribe('https://push.example/a', 'pa', 'aa');
select pg_temp.als('b'); select public.push_subscribe('https://push.example/b', 'pb', 'ab');
insert into public.offers (bank, amount, cond) values ('Neubank', 150, 'Konto eröffnen');
reset role;
select case when exists (select 1 from public.push_queue where user_id = '00000000-0000-0000-0000-0000000000a1'
    and title = 'Neue Aktion zum Prüfen' and body = 'Ben hat Neubank (150 €) eingereicht.' and url = '/?tab=acc&admin=1')
  then 'ok: Admin wird bei neuer Aktion benachrichtigt' else 'FEHLER: keine Nachricht an den Admin' end;
select case when not exists (select 1 from public.push_queue where user_id = '00000000-0000-0000-0000-0000000000b1')
  and not exists (select 1 from public.push_queue where user_id = '00000000-0000-0000-0000-0000000000f1')
  then 'ok: Keine Nachricht an Nicht-Admins oder Admins ohne Gerät' else 'FEHLER: falsche Empfänger' end;

-- Admin legt selbst eine freigegebene Aktion an: keine Nachricht an sich selbst, keine für „ok“
set role authenticated;
select pg_temp.als('a');
insert into public.offers (bank, amount, cond, status) values ('Adminbank', 100, 'x', 'ok');
insert into public.offers (bank, amount, cond) values ('Eigene', 50, 'x');
reset role;
select case when (select count(*) from public.push_queue) = 1
  then 'ok: Keine Nachricht für freigegebene oder eigene Aktionen' else 'FEHLER: zu viele Nachrichten: ' || (select count(*) from public.push_queue) end;
select case when has_function_privilege('authenticated', 'public.push_on_offer()', 'execute')
  then 'FEHLER: Nutzer können den Trigger direkt aufrufen' else 'ok: Trigger-Funktion nicht direkt aufrufbar' end;
