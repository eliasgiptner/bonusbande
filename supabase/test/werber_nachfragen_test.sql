-- Prüft die Nachfragen zur Werber-Prämie (0016). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A = Admin, B wirbt, C wird geworben (Freunde). Werber-Prämie erwartet am 2026-12-04.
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

reset role;
create function pg_temp.fragt(p_tag date) returns boolean language plpgsql as $$
begin
  delete from public.push_queue;
  perform public.push_due_reminders(p_tag);
  return exists (select 1 from public.push_queue where tag like 'werber:%' and user_id = pg_temp.id('b'));
end $$;
create function pg_temp.stand(d jsonb) returns void language sql as $$
  insert into public.user_state (user_id, data) values (pg_temp.id('b'), d)
  on conflict (user_id) do update set data = excluded.data $$;

select case when not pg_temp.fragt('2026-12-03') and pg_temp.fragt('2026-12-04') and not pg_temp.fragt('2026-12-05')
  and pg_temp.fragt('2026-12-07') and pg_temp.fragt('2026-12-10') and not pg_temp.fragt('2026-12-13')
  then 'ok: ohne Antwort dreimal im Abstand von drei Tagen' else 'FEHLER: Nachfragen ohne Antwort' end;

select pg_temp.stand(('{"wpAsk":{"r-' || pg_temp.id('c') || '-' || (select id from public.offers where bank = 'Postbank') || '":{"n":1,"last":"2026-12-05"}}}')::jsonb);
select case when not pg_temp.fragt('2026-12-07') and pg_temp.fragt('2026-12-08') and pg_temp.fragt('2026-12-11') and not pg_temp.fragt('2026-12-14')
  then 'ok: nach „noch nicht“ drei Tage später, höchstens dreimal' else 'FEHLER: Nachfrage nach „noch nicht“' end;

select pg_temp.stand(('{"wpAsk":{"r-' || pg_temp.id('c') || '-' || (select id from public.offers where bank = 'Postbank') || '":{"n":3,"last":"2026-12-10"}}}')::jsonb);
select case when not pg_temp.fragt('2026-12-13') and not pg_temp.fragt('2026-12-16')
  then 'ok: nach dreimal „noch nicht“ keine Nachfrage mehr' else 'FEHLER: fragt nach dreimal weiter' end;

select pg_temp.stand(('{"wp":[{"id":"r-' || pg_temp.id('c') || '-' || (select id from public.offers where bank = 'Postbank') || '","amount":50}]}')::jsonb);
select case when not pg_temp.fragt('2026-12-04') and not pg_temp.fragt('2026-12-07')
  then 'ok: eingetragene Werber-Prämie: keine Nachfrage' else 'FEHLER: fragt trotz eingetragener Werber-Prämie' end;

select pg_temp.stand(('{"wp":"kaputt","wpAsk":{"r-' || pg_temp.id('c') || '-' || (select id from public.offers where bank = 'Postbank') || '":{"n":"x","last":"nie"}}}')::jsonb);
select case when pg_temp.fragt('2026-12-04') then 'ok: kaputter Stand: fragt wie beim ersten Mal' else 'FEHLER: kaputter Stand bricht die Nachfrage' end;

delete from public.friendships;
select case when not pg_temp.fragt('2026-12-04') then 'ok: nicht mehr befreundet: keine Nachfrage' else 'FEHLER: Nachfrage ohne Freundschaft' end;
