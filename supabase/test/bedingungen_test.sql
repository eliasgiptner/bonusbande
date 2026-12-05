-- Prüft die Bedingungs-Bausteine (0009). Jede Zeile "FEHLER" bedeutet ein Problem.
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
insert into public.offers (bank, cond, status, parts) values ('ING', 'x', 'ok',
  '[{"t":"geld","n":2,"mon":true,"folge":true,"min":700,"bis_m":4},{"t":"login","n":1},{"t":"sonst","n":1,"txt":"Video-Ident","opt":true,"amt":50}]');
select case when (select jsonb_array_length(parts) from public.offers where bank = 'ING') = 3 then 'ok: Bausteine speicherbar' else 'FEHLER: Bausteine speichern' end;
insert into public.offers (bank, cond, status, parts) values ('A', 'x', 'ok', '[{"t":"hack"}]');
insert into public.offers (bank, cond, status, parts) values ('B', 'x', 'ok', '[{"t":"geld","onclick":"x"}]');
insert into public.offers (bank, cond, status, parts) values ('C', 'x', 'ok', '[{"t":"geld","n":"<b>"}]');
insert into public.offers (bank, cond, status, parts) values ('D', 'x', 'ok', '[{"t":"sonst"}]');
insert into public.offers (bank, cond, status, parts) values ('E', 'x', 'ok', '{"t":"geld"}');
insert into public.offers (bank, cond, status, parts) values ('F', 'x', 'ok', '[{"t":"geld","bis":"morgen"}]');
select case when (select count(*) from public.offers) = 1 then 'ok: ungültige Bausteine werden abgelehnt' else 'FEHLER: ungültige Bausteine gespeichert' end;
select pg_temp.als('b');
update public.offers set parts = '[]' where bank = 'ING';
reset role;
select case when (select jsonb_array_length(parts) from public.offers where bank = 'ING') = 3 then 'ok: nur Admins ändern Bausteine' else 'FEHLER: Bausteine von Nicht-Admin geändert' end;
