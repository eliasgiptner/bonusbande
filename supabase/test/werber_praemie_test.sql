-- Prüft die Werber-Prämie (0013). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A = Admin, B wirbt, C wird geworben (Freunde), D = fremd.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1', 'a@x.de'), ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'),
  ('00000000-0000-0000-0000-0000000000c1', 'c@x.de'), ('00000000-0000-0000-0000-0000000000d1', 'd@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Anna', 'Admin'), ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'),
  ('00000000-0000-0000-0000-0000000000c1', 'Cara', 'C'), ('00000000-0000-0000-0000-0000000000d1', 'Dora', 'D');
update public.profiles set is_admin = true where first_name = 'Anna';
insert into public.friendships (requester, addressee, status) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'accepted');
create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u || '1', false)::void $$;
grant execute on function pg_temp.als(text) to authenticated;
create function pg_temp.id(u text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || u || '1')::uuid $$;
grant execute on function pg_temp.id(text) to authenticated;

set role authenticated;
select pg_temp.als('a');
insert into public.offers (bank, amount, cond, status, ref_bonus, ref_when, ref_days, ref_parts)
values ('Postbank', 100, 'Gehalt', 'ok', 50, 'bedingungen', 30, '[{"t":"karte","n":3}]');
select case when (select ref_bonus || '/' || ref_when || '/' || ref_days from public.offers where bank = 'Postbank') = '50/bedingungen/30'
  then 'ok: Werber-Prämie speicherbar' else 'FEHLER: Werber-Prämie speichern' end;
insert into public.offers (bank, cond, status, ref_when) values ('X1', 'x', 'ok', 'irgendwann');
insert into public.offers (bank, cond, status, ref_days) values ('X2', 'x', 'ok', -3);
insert into public.offers (bank, cond, status, ref_bonus) values ('X3', 'x', 'ok', -50);
insert into public.offers (bank, cond, status, ref_parts) values ('X4', 'x', 'ok', '[{"t":"hack"}]');
select case when (select count(*) from public.offers) = 1 then 'ok: unsinnige Werber-Angaben werden abgelehnt' else 'FEHLER: unsinnige Werber-Angaben gespeichert' end;

reset role;
insert into public.completions (user_id, offer_id) select pg_temp.id('b'), id from public.offers where bank = 'Postbank';
insert into public.ref_links (user_id, offer_id, code) select pg_temp.id('b'), id, 'B-POST' from public.offers where bank = 'Postbank';
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/b', pg_temp.id('b'), 'x', 'y');
set role authenticated;

select pg_temp.als('c');
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where code = 'B-POST';
update public.ref_uses set opened_at = '2026-10-01', ref_ok_at = '2026-11-03';
select case when (select ref_ok_at from public.ref_uses) = '2026-11-03' then 'ok: Geworbene trägt „für den Werber erfüllt“ ein' else 'FEHLER: ref_ok_at eintragen' end;

select pg_temp.als('d');
update public.ref_uses set ref_ok_at = '2020-01-01';
reset role;
select case when (select ref_ok_at from public.ref_uses) = '2026-11-03' then 'ok: Fremde können das Datum nicht ändern' else 'FEHLER: fremdes ref_ok_at geändert' end;
set role authenticated;

select pg_temp.als('b');
select case when (select ref_ok_at || '/' || ref_bonus || '/' || ref_days || '/' || ref_when from public.my_referrals()) = '2026-11-03/50/30/bedingungen'
  then 'ok: Werber sieht Datum, Betrag und Tage' else 'FEHLER: my_referrals ohne Werber-Prämie' end;
update public.ref_uses set ref_ok_at = '2020-01-01';
reset role;
select case when (select ref_ok_at from public.ref_uses) = '2026-11-03' then 'ok: Werber kann das Datum nicht selbst setzen' else 'FEHLER: Werber ändert ref_ok_at' end;

select public.push_due_reminders('2026-12-03');
select case when not exists (select 1 from public.push_queue where tag like 'werber:%') then 'ok: keine Werber-Erinnerung zu früh' else 'FEHLER: Werber-Erinnerung zu früh' end;
select public.push_due_reminders('2026-12-04');
select case when (select count(*) from public.push_queue where tag like 'werber:%' and user_id = pg_temp.id('b') and body like '%Cara%') = 1
  then 'ok: Werber-Erinnerung einen Tag nach ref_ok_at + ref_days' else 'FEHLER: Werber-Erinnerung fehlt' end;
select public.push_due_reminders('2026-12-04');
select case when (select count(*) from public.push_queue where tag like 'werber:%') = 1 then 'ok: Werber-Erinnerung nur einmal' else 'FEHLER: Werber-Erinnerung doppelt' end;
