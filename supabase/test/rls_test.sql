-- Prüft die Zugriffsregeln. Jede Zeile "FEHLER" bedeutet ein Sicherheitsproblem.
\set ON_ERROR_STOP 0
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'a@x.de'), ('00000000-0000-0000-0000-00000000000b', 'b@x.de');

-- Person A
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.profiles (first_name, last_name) values ('Anna', 'A');
insert into public.user_state (data) values ('{"profile":{"birth":"2000-01-01"}}');
-- Selbst zum Admin machen muss scheitern
update public.profiles set is_admin = true where id = auth.uid();
insert into public.profiles (id, first_name, is_admin) values ('00000000-0000-0000-0000-00000000000b', 'Fake', true);

-- Person B
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into public.profiles (first_name, last_name) values ('Ben', 'B');
select case when count(*) = 2 then 'ok: B sieht beide Namen' else 'FEHLER: Namen' end from public.profiles;
select case when count(*) = 0 then 'ok: B sieht A''s Daten nicht' else 'FEHLER: fremde Daten sichtbar' end from public.user_state;
update public.user_state set data = '{}' where user_id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set first_name = 'Hack' where id = '00000000-0000-0000-0000-00000000000a';
delete from public.user_state where user_id = '00000000-0000-0000-0000-00000000000a';

-- Nicht angemeldet
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'FEHLER: anon liest Profile' from public.profiles limit 1;
select 'FEHLER: anon liest Daten' from public.user_state limit 1;

-- Prüfen als Superuser
reset role;
select case when (select is_admin from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = false then 'ok: kein Selbst-Admin' else 'FEHLER: Selbst-Admin' end;
select case when (select first_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Anna' then 'ok: fremdes Profil unverändert' else 'FEHLER: fremdes Profil geändert' end;
select case when (select data->'profile'->>'birth' from public.user_state where user_id = '00000000-0000-0000-0000-00000000000a') = '2000-01-01' then 'ok: fremde Daten unverändert' else 'FEHLER: fremde Daten geändert' end;

-- Versionierung + updated_at
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.user_state set data = '{"v":2}', version = version + 1 where user_id = auth.uid() and version = 1;
with x as (update public.user_state set data = '{"v":3}', version = version + 1 where user_id = auth.uid() and version = 1 returning 1)
select case when count(*) = 0 then 'ok: veraltete Version wird nicht geschrieben' else 'FEHLER: Versionskonflikt' end from x;

-- Konto löschen
select public.delete_my_account();
reset role;
select case when not exists (select 1 from public.user_state where user_id = '00000000-0000-0000-0000-00000000000a')
  and not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a') then 'ok: Konto samt Daten gelöscht' else 'FEHLER: Löschen' end;
