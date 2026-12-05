-- Prüft die einheitlichen Angaben je Aktion (0011). Jede Zeile "FEHLER" bedeutet ein Problem.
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
insert into public.offers (bank, cond, status, lock_never, lock_scope, lock_banks, lock_group, resident_de, product, payout_kind, payout_note,
  promo_code, open_via, ident, ref_combo, source, checked_at, parts)
values ('comdirect', 'x', 'ok', false, 'konto', 'Commerzbank', true, true, 'Girokonto', 'gutschein', 'Amazon-Gutschein',
  'PRAEMIE25', 'online', 'video', false, 'https://www.comdirect.de/konto/girokonto.html', '2026-12-05',
  '[{"t":"karte","n":1,"sum":500},{"t":"geld","n":2,"mon":true,"min":700,"fremd":true},{"t":"login","n":3,"mon":true}]');
select case when (select promo_code || '/' || lock_scope || '/' || payout_kind || '/' || ref_combo || '/' || lock_group from public.offers where bank = 'comdirect') = 'PRAEMIE25/konto/gutschein/false/true'
  then 'ok: Angaben und neue Bausteine speicherbar' else 'FEHLER: Angaben speichern' end;
insert into public.offers (bank, cond, status, lock_scope) values ('A', 'x', 'ok', 'irgendwas');
insert into public.offers (bank, cond, status, payout_kind) values ('B', 'x', 'ok', 'bitcoin');
insert into public.offers (bank, cond, status, promo_code) values ('C', 'x', 'ok', 'mit leer');
insert into public.offers (bank, cond, status, source) values ('D', 'x', 'ok', 'javascript:alert(1)');
insert into public.offers (bank, cond, status, source) values ('E', 'x', 'ok', 'https://x.de/"><script>');
insert into public.offers (bank, cond, status, open_via) values ('F', 'x', 'ok', 'telefon');
insert into public.offers (bank, cond, status, parts) values ('G', 'x', 'ok', '[{"t":"karte","sum":"viel"}]');
insert into public.offers (bank, cond, status, parts) values ('H', 'x', 'ok', '[{"t":"geld","fremd":"ja"}]');
select case when (select count(*) from public.offers) = 1 then 'ok: unsinnige Angaben werden abgelehnt' else 'FEHLER: unsinnige Angaben gespeichert' end;
select pg_temp.als('b');
update public.offers set promo_code = 'HACK', ref_combo = true where bank = 'comdirect';
set role anon;
select case when (select promo_code from public.offers where bank = 'comdirect') = 'PRAEMIE25' then 'ok: für alle lesbar, nur Admins ändern' else 'FEHLER: Angaben von Nicht-Admin geändert' end;
