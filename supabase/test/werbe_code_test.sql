-- Prüft 0021: bank_info.ref_code (Link oder Code). Jede Zeile "FEHLER" bedeutet ein Problem.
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
insert into public.bank_info (bank, ref_kind, ref_code) values ('Consorsbank', 'einzeln', true);
select case when (select ref_code from public.bank_info where bank = 'Consorsbank') then 'ok: Prämio-Team trägt „Code“ ein' else 'FEHLER: ref_code anlegen' end;
select pg_temp.als('b');
update public.bank_info set ref_code = false where bank = 'Consorsbank';
select case when (select ref_code from public.bank_info where bank = 'Consorsbank') then 'ok: andere können „Code“ nicht ändern' else 'FEHLER: ref_code von Nicht-Admin geändert' end;
set role anon;
select case when (select ref_code from public.bank_info where bank = 'Consorsbank') then 'ok: „Code“ für alle lesbar' else 'FEHLER: ref_code lesen' end;
reset role;
