-- Prüft die Push-Erinnerungen für einzelne Bedingungen (0019). Jede Zeile "FEHLER" bedeutet ein Problem.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-00000000b0e1', 'pb@x.de'), ('00000000-0000-0000-0000-00000000b0f1', 'pc@x.de');
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values ('https://push.example/pb', '00000000-0000-0000-0000-00000000b0e1', 'x', 'y');
insert into public.user_state (user_id, data) values
  ('00000000-0000-0000-0000-00000000b0e1', '{"items":[],"pushRem":[
     {"d":"2026-12-20","b":"DKB","t":"Geldeingang ab 700 € (1 von 3)","id":"a1:0:1"},
     {"d":"2027-01-20","b":"DKB","t":"Geldeingang ab 700 € (2 von 3)","id":"a1:0:2"},
     {"d":"kaputt","b":"X","t":"y","id":"a2:0:1"},
     {"d":"2026-12-20","b":"","t":"","id":"a3:0:1"}]}'),
  ('00000000-0000-0000-0000-00000000b0f1', '{"pushRem":[{"d":"2026-12-20","b":"ING","t":"Login","id":"c:0:1"}]}');

delete from public.push_queue;
select public.push_part_reminders('2026-12-20') \g /dev/null
select case when (select count(*) from public.push_queue) = 1
  and (select title || '|' || body || '|' || url from public.push_queue) = 'DKB|Denk dran: Geldeingang ab 700 € (1 von 3)|/?tab=cal'
  then 'ok: Erinnerung am Tag, ohne Push-Abo keine, kaputte Einträge übersprungen' else 'FEHLER: Erinnerung für Bedingung' end;

delete from public.push_queue;
select public.push_due_reminders('2026-12-20') \g /dev/null
select public.push_due_reminders('2026-12-20');
select case when (select count(*) from public.push_queue where tag like 'part:%') = 1
  then 'ok: über push_due_reminders, am selben Tag nicht doppelt' else 'FEHLER: doppelte Erinnerung' end;

delete from public.push_queue;
select public.push_part_reminders('2026-12-21') \g /dev/null
select case when (select count(*) from public.push_queue) = 0 and public.push_part_reminders('2027-01-20') = 1
  then 'ok: nur am eingetragenen Tag' else 'FEHLER: falscher Tag' end;

update public.user_state set data = '{"pushRem":"kein Array"}' where user_id = '00000000-0000-0000-0000-00000000b0e1';
select case when public.push_part_reminders('2026-12-20') = 0 then 'ok: unsinniger Stand stört nicht' else 'FEHLER: unsinniger Stand' end;

select case when has_function_privilege('authenticated', 'public.push_part_reminders(date)', 'execute')
  or has_function_privilege('anon', 'public.push_part_reminders(date)', 'execute')
  then 'FEHLER: Nutzer dürfen Erinnerungen auslösen' else 'ok: nur der Server löst Erinnerungen aus' end;
