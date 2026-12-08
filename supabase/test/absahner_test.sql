-- Prüft den Prämien-Absahner des Monats (0020). Jede Zeile "FEHLER" bedeutet ein Problem.
-- B, C = Freunde, D = fremd, E = Freund ohne Prämie.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'), ('00000000-0000-0000-0000-0000000000c1', 'c@x.de'),
  ('00000000-0000-0000-0000-0000000000d1', 'd@x.de'), ('00000000-0000-0000-0000-0000000000e1', 'e@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'), ('00000000-0000-0000-0000-0000000000c1', 'Cara', 'C'),
  ('00000000-0000-0000-0000-0000000000d1', 'Dora', 'D'), ('00000000-0000-0000-0000-0000000000e1', 'Emil', 'E');
insert into public.friendships (requester, addressee, status) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'accepted'),
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'accepted'),
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', 'pending');
insert into public.offers (bank, amount, cond, status) values
  ('Bank 50', 50, 'x', 'ok'), ('Bank 100', 100, 'x', 'ok'), ('Bank 300', 300, 'x', 'ok'), ('Alt 80', 80, 'x', 'archived');

create function pg_temp.vormonat() returns timestamptz language sql as $$
  select ((date_trunc('month', now() at time zone 'Europe/Berlin') - interval '1 month') at time zone 'Europe/Berlin') + interval '3 days'
$$;
-- B: 50 + 80 (archiviert, zählt trotzdem) = 130 im Vormonat. C: 100 im Vormonat, 300 in diesem Monat.
-- D (fremd): 300 im Vormonat. E: nichts.
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000b1', id, pg_temp.vormonat() from public.offers where bank in ('Bank 50', 'Alt 80');
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000c1', id, pg_temp.vormonat() from public.offers where bank = 'Bank 100';
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000c1', id, now() from public.offers where bank = 'Bank 300';
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000d1', id, pg_temp.vormonat() from public.offers where bank = 'Bank 300';
grant execute on function pg_temp.vormonat() to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false) \g /dev/null
select case when (select first_name || ':' || amount || ':' || done from public.friends_absahner()) = 'Ben:130:2'
  and (select count(*) from public.friends_absahner()) = 1
  then 'ok: nur der Vormonat zählt, fremde nicht, archivierte Aktionen schon, nur Platz eins'
  else 'FEHLER: falscher Absahner für B' end;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false) \g /dev/null
select case when (select first_name from public.friends_absahner()) = 'Ben'
  then 'ok: C sieht B als Absahner' else 'FEHLER: Absahner für C' end;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false) \g /dev/null
select case when (select first_name || ':' || amount from public.friends_absahner()) = 'Dora:300'
  then 'ok: offene Anfrage macht noch nicht zum Freund' else 'FEHLER: D sieht Fremde' end;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false) \g /dev/null
select case when (select first_name from public.friends_absahner()) = 'Ben'
  then 'ok: auch wer selbst nichts hat, sieht den Absahner' else 'FEHLER: Absahner für E' end;
reset role;
delete from public.friendships where '00000000-0000-0000-0000-0000000000e1' in (requester, addressee);
set role authenticated;
select case when (select count(*) from public.friends_absahner()) = 0
  then 'ok: ohne Prämien kein Absahner' else 'FEHLER: Absahner ohne Prämie' end;

select set_config('request.jwt.claim.sub', '', false) \g /dev/null
select case when (select count(*) from public.friends_absahner()) = 0 then 'ok: ohne Anmeldung leer' else 'FEHLER: ohne Anmeldung' end;
reset role;
select case when has_function_privilege('anon', 'public.friends_absahner()', 'execute')
  then 'FEHLER: anon darf den Absahner abfragen' else 'ok: nur Angemeldete' end;
