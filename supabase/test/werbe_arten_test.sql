-- Prüft die Werbe-Arten (0008). Jede Zeile "FEHLER" bedeutet ein Problem.
-- A = Admin, B = Werber, C und E = Freunde von B, D = fremd.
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
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'accepted');
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/b', '00000000-0000-0000-0000-0000000000b1', 'k', 'a');
insert into public.offers (bank, amount, cond, status) values
  ('Postbank', 100, 'Gehalt', 'ok'), ('DKB', 50, 'Karte', 'ok'), ('Commerzbank', 80, 'Depot', 'ok');

create function pg_temp.als(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when u = '' then '' else '00000000-0000-0000-0000-0000000000' || u || '1' end, false)::void
$$;
grant execute on function pg_temp.als(text) to anon, authenticated;
create function pg_temp.id(u text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || u || '1')::uuid $$;
grant execute on function pg_temp.id(text) to anon, authenticated;
create function pg_temp.offer(b text) returns uuid language sql as $$ select id from public.offers where bank = b $$;
grant execute on function pg_temp.offer(text) to anon, authenticated;

-- Bank-Regeln pflegt nur das Prämio-Team
set role authenticated;
select pg_temp.als('b');
insert into public.bank_info (bank, ref_kind) values ('DKB', 'link');
select pg_temp.als('a');
insert into public.bank_info (bank, ref_kind, ref_max, ref_period, claim_months, ref_note, source)
  values ('Postbank', 'nachtraeglich', 10, 'jahr', 3, 'Formular „Jetzt Prämie sichern“', 'https://www.postbank.de/x');
select case when (select count(*) from public.bank_info) = 1 then 'ok: Bank-Regeln nur vom Prämio-Team' else 'FEHLER: Bank-Regeln anlegen' end;
set role anon;
select case when (select ref_kind from public.bank_info) = 'nachtraeglich' then 'ok: Bank-Regeln für alle lesbar' else 'FEHLER: Bank-Regeln lesen' end;

-- Ohne Link nur, wenn die Art keinen braucht
set role authenticated;
select pg_temp.als('b');
insert into public.bank_refs (bank, code) values ('Postbank', '');
insert into public.bank_refs (bank, code) values ('Commerzbank', '');
select case when (select count(*) from public.bank_refs) = 1 then 'ok: leeres Link-Feld nur bei Banken ohne Link' else 'FEHLER: leeres Link-Feld' end;
insert into public.bank_refs (bank, code, own_kind) values ('DKB', '', 'einzeln');
insert into public.bank_ref_codes (bank, code) values ('DKB', 'https://dkb.example/1'), ('DKB', 'https://dkb.example/2');
insert into public.bank_ref_codes (user_id, bank, code) values (pg_temp.id('c'), 'DKB', 'fremd');
select case when (select count(*) from public.bank_ref_codes) = 2 then 'ok: Link-Register nur für sich selbst' else 'FEHLER: Link-Register' end;

-- Nachträglich melden (Postbank)
select pg_temp.als('c');
select case when (select kind || '/' || free || '/' || claim_months from public.ref_choices(pg_temp.offer('Postbank'))) = 'nachtraeglich/10/3'
  then 'ok: Auswahl kennt Art, freie Plätze und Meldefrist' else 'FEHLER: ref_choices nachträglich' end;
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where offer_id = pg_temp.offer('Postbank');
update public.ref_uses set opened_at = '2026-12-01' where offer_id = pg_temp.offer('Postbank');
reset role;
select case when exists (select 1 from public.push_queue where user_id = pg_temp.id('b') and title like '%Postbank%' and body like 'Cara%01.03.2027%')
  then 'ok: Werber bekommt Bescheid, mit Meldefrist' else 'FEHLER: kein Bescheid an den Werber' end;
set role authenticated;
select pg_temp.als('b');
select case when (select claim_until from public.my_referrals() where bank = 'Postbank') = '2027-03-01'
  then 'ok: Werber sieht, wen er bis wann melden muss' else 'FEHLER: my_referrals' end;
select public.ref_mark_reported(pg_temp.id('c'), pg_temp.offer('Postbank'), true);
select pg_temp.als('d');
select public.ref_mark_reported(pg_temp.id('c'), pg_temp.offer('Postbank'), false);
select case when (select count(*) from public.my_referrals()) = 0 then 'ok: Fremde sehen keine Geworbenen' else 'FEHLER: my_referrals für Fremde' end;
reset role;
select case when (select reported_at from public.ref_uses where offer_id = pg_temp.offer('Postbank')) is not null
  then 'ok: nur der Werber hakt „gemeldet“ ab' else 'FEHLER: gemeldet' end;

-- Limit mit Werbungen außerhalb der App: 10 pro Jahr, 1 in der App, 9 außerhalb
set role authenticated;
select pg_temp.als('b');
update public.bank_refs set ext_used = 9 where bank = 'Postbank';
select case when (select free || '/' || used from public.bank_refs_of(pg_temp.id('b')) where bank = 'Postbank') = '0/10'
  then 'ok: außerhalb der App geworben zählt zum Limit' else 'FEHLER: Limit mit ext_used' end;
select pg_temp.als('e');
select case when (select free from public.ref_choices(pg_temp.offer('Postbank'))) = 0 then 'ok: volles Limit wird angezeigt' else 'FEHLER: volles Limit' end;
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where offer_id = pg_temp.offer('Postbank');
select case when (select count(*) from public.ref_uses) = 0 then 'ok: bei vollem Limit nicht mehr wählbar' else 'FEHLER: Limit überschritten' end;
select pg_temp.als('c');
update public.ref_uses set status = 'started' where offer_id = pg_temp.offer('Postbank');
select case when (select count(*) from public.ref_uses) = 1 then 'ok: wer schon gewählt hat, behält den Werber' else 'FEHLER: eigener Platz' end;

-- Einzel-Links (DKB, eigene Angabe von B)
select pg_temp.als('c');
select case when (select code || '/' || kind || '/' || free from public.ref_choices(pg_temp.offer('DKB'))) = '/einzeln/2'
  then 'ok: Einzel-Links bleiben vor der Wahl verborgen' else 'FEHLER: Einzel-Links sichtbar' end;
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where offer_id = pg_temp.offer('DKB');
select case when public.ref_my_code(pg_temp.offer('DKB')) = 'https://dkb.example/1' and (select count(*) from public.bank_ref_codes) = 1
  then 'ok: beim Wählen wird genau ein Link zugeteilt' else 'FEHLER: Zuteilung' end;
update public.bank_ref_codes set given_to = pg_temp.id('c');
select pg_temp.als('e');
select case when (select code || '/' || free from public.ref_choices(pg_temp.offer('DKB'))) = '/1' and (select count(*) from public.bank_ref_codes) = 0
  then 'ok: andere sehen den vergebenen Link nicht' else 'FEHLER: fremder Einzel-Link sichtbar' end;
insert into public.ref_uses (offer_id, ref_id) select offer_id, id from public.ref_links where offer_id = pg_temp.offer('DKB');
select case when public.ref_my_code(pg_temp.offer('DKB')) = 'https://dkb.example/2' then 'ok: nächste Person bekommt den nächsten Link' else 'FEHLER: zweiter Link' end;
select pg_temp.als('c');
delete from public.ref_uses where offer_id = pg_temp.offer('DKB');
select pg_temp.als('b');
select case when (select free from public.bank_refs_of(pg_temp.id('b')) where bank = 'DKB') = 1
  then 'ok: abgewählter Link wird wieder frei' else 'FEHLER: Link nicht freigegeben' end;
select pg_temp.als('d');
select case when (select count(*) from public.bank_refs_of(pg_temp.id('b'))) = 0 then 'ok: Fremde sehen das Portfolio nicht' else 'FEHLER: Portfolio für Fremde' end;

reset role;
select case when (select count(*) from pg_class where relname in ('bank_info', 'bank_ref_codes') and relrowsecurity) = 2
  then 'ok: bank_info und bank_ref_codes mit Zugriffsregeln' else 'FEHLER: RLS fehlt' end;
