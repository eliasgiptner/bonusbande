-- Prüft die Werbe-Pause und den Kündigungslink (0014). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A = Admin, B wirbt, C und E werden geworben (Freunde von B), D = fremd.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values
  ('00000000-0000-0000-0000-0000000000a1', 'a@x.de'), ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'),
  ('00000000-0000-0000-0000-0000000000c1', 'c@x.de'), ('00000000-0000-0000-0000-0000000000d1', 'd@x.de'),
  ('00000000-0000-0000-0000-0000000000e1', 'e@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Anna', 'Admin'), ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'),
  ('00000000-0000-0000-0000-0000000000c1', 'Cara', 'C'), ('00000000-0000-0000-0000-0000000000d1', 'Dora', 'D'),
  ('00000000-0000-0000-0000-0000000000e1', 'Emil', 'E');
update public.profiles set is_admin = true where first_name = 'Anna';
insert into public.friendships (requester, addressee, status) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'accepted'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000e1', 'accepted');
create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u || '1', false)::void $$;
grant execute on function pg_temp.als(text) to authenticated;

set role authenticated;
select pg_temp.als('a');
insert into public.offers (bank, amount, cond, status) values ('Testbank', 100, 'x', 'ok');
insert into public.bank_info (bank, cancel_url) values ('Testbank', 'https://bank.example/kuendigen');
select case when (select cancel_url from public.bank_info where bank = 'Testbank') = 'https://bank.example/kuendigen'
  then 'ok: Admin speichert den Kündigungslink' else 'FEHLER: Kündigungslink speichern' end;
update public.bank_info set cancel_url = 'javascript:alert(1)' where bank = 'Testbank';
select case when (select cancel_url from public.bank_info where bank = 'Testbank') = 'https://bank.example/kuendigen'
  then 'ok: gefährlicher Kündigungslink abgelehnt' else 'FEHLER: gefährlicher Kündigungslink gespeichert' end;
select pg_temp.als('b');
update public.bank_info set cancel_url = 'https://boese.example/' where bank = 'Testbank';
select case when (select cancel_url from public.bank_info where bank = 'Testbank') = 'https://bank.example/kuendigen'
  then 'ok: Kündigungslink ändert nur das Prämio-Team' else 'FEHLER: Nutzer ändert den Kündigungslink' end;

-- B hinterlegt seinen Bank-Link
insert into public.bank_refs (bank, code) values ('Testbank', 'https://bank.example/ben');
select pg_temp.als('c');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Testbank'))) = 1
  then 'ok: ohne Pause steht Bens Link in der Auswahl' else 'FEHLER: Bens Link fehlt in der Auswahl' end;
insert into public.ref_uses (offer_id, ref_id)
  select offer_id, id from public.ref_links where code = 'https://bank.example/ben';
select case when (select count(*) from public.ref_uses) = 1 then 'ok: Cara wählt Bens Link' else 'FEHLER: Cara kann Bens Link nicht wählen' end;

-- B pausiert ab heute
select pg_temp.als('b');
insert into public.ref_pauses (bank, pause_from) values ('Testbank', current_date);
select case when (select count(*) from public.ref_pauses) = 1 then 'ok: eigene Pause gespeichert' else 'FEHLER: eigene Pause nicht gespeichert' end;
select case when (select count(*) from public.bank_refs_of('00000000-0000-0000-0000-0000000000b1')) = 1
  then 'ok: Ben sieht seinen pausierten Link selbst' else 'FEHLER: Ben sieht seinen Link nicht' end;

select pg_temp.als('e');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Testbank'))) = 0
  then 'ok: pausierter Link fehlt in Emils Auswahl' else 'FEHLER: pausierter Link wird angeboten' end;
select case when (select count(*) from public.bank_refs_of('00000000-0000-0000-0000-0000000000b1')) = 0
  and (select count(*) from public.bank_refs) = 0
  then 'ok: pausierter Link fehlt in Bens Profil' else 'FEHLER: pausierter Link im Profil sichtbar' end;
insert into public.ref_uses (offer_id, ref_id)
  select l.offer_id, l.id from public.ref_links l join public.offers o on o.id = l.offer_id where o.bank = 'Testbank';
select case when (select count(*) from public.ref_uses) = 0 then 'ok: pausierten Link kann niemand neu wählen' else 'FEHLER: pausierter Link wählbar' end;

select pg_temp.als('c');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Testbank'))) = 1
  then 'ok: Cara behält den schon gewählten Link' else 'FEHLER: Cara verliert ihren Link' end;

-- Fremde Pausen: nicht sehen, nicht ändern, nicht für andere anlegen
select pg_temp.als('d');
select case when (select count(*) from public.ref_pauses) = 0 then 'ok: fremde Pausen unsichtbar' else 'FEHLER: fremde Pausen sichtbar' end;
update public.ref_pauses set pause_from = '2099-01-01';
delete from public.ref_pauses;
insert into public.ref_pauses (user_id, bank, pause_from) values ('00000000-0000-0000-0000-0000000000b1', 'Andere', current_date);
reset role;
select case when (select count(*) from public.ref_pauses) = 1 and (select pause_from from public.ref_pauses) = current_date
  then 'ok: fremde Pausen lassen sich nicht ändern oder anlegen' else 'FEHLER: fremde Pause geändert' end;
set role authenticated;

-- Pause in der Zukunft: Link noch da; Pause gelöscht: Link wieder da
select pg_temp.als('b');
update public.ref_pauses set pause_from = current_date + 30;
select pg_temp.als('e');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Testbank'))) = 1
  then 'ok: Pause in der Zukunft greift noch nicht' else 'FEHLER: Pause in der Zukunft greift schon' end;
select pg_temp.als('b');
delete from public.ref_pauses;
select case when (select count(*) from public.ref_pauses) = 0 then 'ok: Pause aufheben' else 'FEHLER: Pause lässt sich nicht aufheben' end;
reset role;
