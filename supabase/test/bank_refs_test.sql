-- Prüft die Werbelinks je Bank (0007). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A = Admin, B und C = Freunde, D = fremd.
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
insert into public.offers (bank, amount, cond, status, ref_limit) values
  ('Postbank', 100, 'Gehalt', 'ok', 0), ('DKB', 50, 'Karte', 'ok', 0), ('Commerzbank AG', 80, 'Depot', 'ok', 0);

create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case u when 'a' then '00000000-0000-0000-0000-0000000000a1'
    when 'b' then '00000000-0000-0000-0000-0000000000b1' when 'c' then '00000000-0000-0000-0000-0000000000c1'
    when 'd' then '00000000-0000-0000-0000-0000000000d1' else '' end, false)::void
$$;
grant execute on function pg_temp.als(text) to anon, authenticated;
create function pg_temp.id(u text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || u || '1')::uuid
$$;
grant execute on function pg_temp.id(text) to anon, authenticated;
create function pg_temp.offer(b text) returns uuid language sql as $$ select id from public.offers where bank = b $$;
grant execute on function pg_temp.offer(text) to anon, authenticated;

select case when public.bank_norm('Post-Bank AG') = public.bank_norm('Postbank') and public.bank_norm('Commerzbank') = public.bank_norm('Commerzbank AG')
  and public.bank_norm('DKB') <> public.bank_norm('Postbank') then 'ok: Banknamen werden wie in der App verglichen' else 'FEHLER: bank_norm' end;

set role authenticated;
select pg_temp.als('b');
insert into public.bank_refs (bank, code) values ('Postbank', 'https://post.example/b'), ('Commerzbank', 'COBA-B');
insert into public.bank_refs (bank, code) values ('Post Bank', 'doppelt');
select case when (select count(*) from public.bank_refs) = 2 then 'ok: Bank-Werbelinks ohne Abschluss anlegbar, je Bank einer' else 'FEHLER: Bank-Werbelinks anlegen' end;
insert into public.bank_refs (user_id, bank, code) values (pg_temp.id('c'), 'DKB', 'fremd');
insert into public.bank_refs (bank, code) values ('DKB', '');
select case when (select count(*) from public.bank_refs) = 2 then 'ok: keine fremden oder leeren Bank-Links' else 'FEHLER: fremder oder leerer Bank-Link' end;

select pg_temp.als('d');
select case when (select count(*) from public.bank_refs) = 0 then 'ok: Fremde sehen Bank-Werbelinks nicht' else 'FEHLER: Bank-Werbelinks für Fremde sichtbar' end;
select case when (select count(*) from public.ref_choices(pg_temp.offer('Postbank'))) = 0 then 'ok: Fremde bekommen keinen Bank-Link als Werber' else 'FEHLER: Bank-Link für Fremde' end;
update public.bank_refs set code = 'gekapert';
delete from public.bank_refs;

select pg_temp.als('c');
select case when (select count(*) from public.bank_refs) = 2 then 'ok: Freund sieht das Werbelink-Portfolio' else 'FEHLER: Portfolio für Freunde' end;
select case when (select code from public.ref_choices(pg_temp.offer('Postbank')) where from_bank) = 'https://post.example/b'
  then 'ok: Bank-Link erscheint bei der Aktion dieser Bank' else 'FEHLER: Bank-Link fehlt bei der Aktion' end;
select case when (select count(*) from public.ref_choices(pg_temp.offer('Commerzbank AG'))) = 1 then 'ok: Rechtsform im Namen stört nicht' else 'FEHLER: Commerzbank AG' end;
select case when (select count(*) from public.ref_choices(pg_temp.offer('DKB'))) = 0 then 'ok: Bank-Link nur bei der passenden Bank' else 'FEHLER: Bank-Link bei falscher Bank' end;
select case when (select count(*) from public.ref_choices(pg_temp.offer('Postbank'))) = 1 then 'ok: kein doppelter Link bei erneutem Öffnen' else 'FEHLER: doppelter Link' end;
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where code = 'https://post.example/b';
select case when (select count(*) from public.ref_uses) = 1 then 'ok: Bank-Link als Werber wählbar' else 'FEHLER: Bank-Link wählen' end;

select pg_temp.als('b');
update public.bank_refs set code = 'https://post.example/neu' where bank = 'Postbank';
reset role;
select case when (select code from public.ref_links where offer_id = pg_temp.offer('Postbank')) = 'https://post.example/neu'
  then 'ok: geänderter Bank-Link gilt auch für die Aktion' else 'FEHLER: Bank-Link nicht übernommen' end;
set role authenticated;
select pg_temp.als('b');
update public.ref_links set code = 'NUR-DIESE-AKTION' where offer_id = pg_temp.offer('Postbank');
update public.bank_refs set code = 'https://post.example/spaeter' where bank = 'Postbank';
reset role;
select case when (select code from public.ref_links where offer_id = pg_temp.offer('Postbank')) = 'NUR-DIESE-AKTION'
  then 'ok: eigener Link für eine Aktion geht vor' else 'FEHLER: Aktions-Link überschrieben' end;
set role authenticated;
select pg_temp.als('b');
delete from public.bank_refs where bank = 'Commerzbank';
reset role;
select case when not exists (select 1 from public.ref_links where offer_id = pg_temp.offer('Commerzbank AG'))
  and exists (select 1 from public.ref_links where offer_id = pg_temp.offer('Postbank'))
  then 'ok: gelöschter Bank-Link verschwindet, eigene Aktions-Links bleiben' else 'FEHLER: Löschen Bank-Link' end;

-- Admin-Links sehen alle
set role authenticated;
select pg_temp.als('a');
insert into public.bank_refs (bank, code) values ('DKB', 'DKB-TEAM');
select pg_temp.als('d');
select case when (select count(*) from public.bank_refs) = 1 and (select count(*) from public.ref_choices(pg_temp.offer('DKB'))) = 1
  then 'ok: Bank-Links vom Prämio-Team sieht jeder' else 'FEHLER: Team-Links' end;
reset role;
select case when (select count(*) from pg_class where relname = 'bank_refs' and relrowsecurity) = 1 then 'ok: bank_refs mit Zugriffsregeln' else 'FEHLER: bank_refs ohne RLS' end;
