-- Prüft die Angaben zur Kontoführung (0010). Jede Zeile "FEHLER" bedeutet ein Problem.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values ('00000000-0000-0000-0000-0000000000a1', 'a@x.de'), ('00000000-0000-0000-0000-0000000000b1', 'b@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Anna', 'Admin'), ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B');
update public.profiles set is_admin = true where first_name = 'Anna';
create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u || '1', false)::void $$;
grant execute on function pg_temp.als(text) to authenticated;

set role authenticated;
select pg_temp.als('a');
insert into public.offers (bank, cond, status, fee, free_in, free_age, free_edu, fee_note)
  values ('DKB', 'x', 'ok', 4.50, 700, 28, false, 'Gilt für das erste Konto.');
select case when (select fee || '/' || free_in || '/' || free_age from public.offers where bank = 'DKB') = '4.50/700/28'
  then 'ok: Kontoführung speicherbar' else 'FEHLER: Kontoführung speichern' end;
insert into public.offers (bank, cond, status, fee) values ('A', 'x', 'ok', 500);
insert into public.offers (bank, cond, status, free_in) values ('B', 'x', 'ok', -1);
insert into public.offers (bank, cond, status, free_age) values ('C', 'x', 'ok', 0);
insert into public.offers (bank, cond, status, fee_note) values ('D', 'x', 'ok', repeat('x', 301));
select case when (select count(*) from public.offers) = 1 then 'ok: unsinnige Werte werden abgelehnt' else 'FEHLER: unsinnige Werte gespeichert' end;
select pg_temp.als('b');
update public.offers set fee = 0 where bank = 'DKB';
set role anon;
select case when (select fee from public.offers where bank = 'DKB') = 4.50 then 'ok: für alle lesbar, nur Admins ändern' else 'FEHLER: Kontoführung von Nicht-Admin geändert' end;
