-- Prüft die Profil-Übersicht (0022). Jede Zeile "FEHLER" bedeutet ein Problem.
-- B, C = Freunde, D = fremd (nur Anfrage offen).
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
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', 'pending');
insert into public.offers (bank, amount, cond, status) values
  ('Bank 50', 50, 'x', 'ok'), ('Bank 100', 100, 'x', 'ok'), ('Alt 80', 80, 'x', 'archived');
-- B: 50 (vor einem Jahr) + 80 (archiviert) = 130, zwei Aktionen.
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000b1', id, now() - interval '1 year' from public.offers where bank = 'Bank 50';
insert into public.completions (user_id, offer_id, completed_at)
  select '00000000-0000-0000-0000-0000000000b1', id, now() from public.offers where bank = 'Alt 80';
-- B wirbt: C hat eröffnet, D hat geschafft, E hat nur gewählt (zählt nicht).
insert into public.ref_links (offer_id, user_id, code)
  select id, '00000000-0000-0000-0000-0000000000b1', 'https://bank.example/b' from public.offers where bank = 'Bank 100';
insert into public.ref_uses (user_id, offer_id, ref_id, status, opened_at)
  select '00000000-0000-0000-0000-0000000000c1', l.offer_id, l.id, 'started', current_date from public.ref_links l;
insert into public.ref_uses (user_id, offer_id, ref_id, status)
  select '00000000-0000-0000-0000-0000000000d1', l.offer_id, l.id, 'done' from public.ref_links l;
insert into public.ref_uses (user_id, offer_id, ref_id, status)
  select '00000000-0000-0000-0000-0000000000e1', l.offer_id, l.id, 'started' from public.ref_links l;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false) \g /dev/null
select case when (select amount || ':' || done || ':' || recruited from public.person_stats('00000000-0000-0000-0000-0000000000b1')) = '130:2:2'
  then 'ok: eigene Bilanz seit Beginn, archivierte Aktionen zählen, nur eröffnete Werbungen'
  else 'FEHLER: eigene Bilanz falsch' end;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false) \g /dev/null
select case when (select amount || ':' || recruited from public.person_stats('00000000-0000-0000-0000-0000000000b1')) = '130:2'
  then 'ok: Freund sieht die Bilanz' else 'FEHLER: Freund sieht die Bilanz nicht' end;
select case when (select amount || ':' || done || ':' || recruited from public.person_stats('00000000-0000-0000-0000-0000000000c1')) = '0:0:0'
  then 'ok: ohne Prämien null' else 'FEHLER: leere Bilanz' end;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', false) \g /dev/null
select case when (select count(*) from public.person_stats('00000000-0000-0000-0000-0000000000b1')) = 0
  then 'ok: Fremde (offene Anfrage) sehen nichts' else 'FEHLER: Fremde sehen die Bilanz' end;

select set_config('request.jwt.claim.sub', '', false) \g /dev/null
select case when (select count(*) from public.person_stats('00000000-0000-0000-0000-0000000000b1')) = 0
  then 'ok: ohne Anmeldung leer' else 'FEHLER: ohne Anmeldung' end;
reset role;
select case when has_function_privilege('anon', 'public.person_stats(uuid)', 'execute')
  then 'FEHLER: anon darf person_stats aufrufen' else 'ok: anon darf person_stats nicht aufrufen' end;
