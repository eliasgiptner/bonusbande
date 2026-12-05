-- Prüft die Community-Regeln (0002). Jede Zeile "FEHLER" bedeutet ein Problem.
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

-- ---------- Namen nur einmal ----------
set role authenticated;
select pg_temp.als('d');
select case when public.name_free('  ben ', 'b') = false then 'ok: Vergebener Name wird erkannt (Groß/klein, Leerzeichen egal)' else 'FEHLER: name_free' end;
select case when public.name_free('Dora', 'D') then 'ok: Eigener Name zählt nicht als vergeben' else 'FEHLER: eigener Name' end;
update public.profiles set first_name = 'BEN', last_name = ' b' where id = pg_temp.id('d');
select case when (select first_name from public.profiles where id = pg_temp.id('d')) = 'Dora' then 'ok: Umbenennen auf vergebenen Namen abgelehnt' else 'FEHLER: doppelter Name möglich' end;
update public.profiles set first_name = 'Dora', last_name = 'Dietrich' where id = pg_temp.id('d');
select case when (select last_name from public.profiles where id = pg_temp.id('d')) = 'Dietrich' then 'ok: Freier Name lässt sich setzen' else 'FEHLER: freier Name' end;
update public.profiles set first_name = 'Dora', last_name = 'D' where id = pg_temp.id('d');
reset role;

-- ---------- Freunde ----------
set role authenticated;
select pg_temp.als('b');
select case when (select count(*) from public.search_people('ra')) = 2 then 'ok: Suche findet Namen' else 'FEHLER: Suche' end;
select case when (select count(*) from public.search_people('x')) = 0 then 'ok: Suche braucht 2 Zeichen' else 'FEHLER: Suche mit 1 Zeichen' end;
select case when (select count(*) from public.search_people('%%')) = 0 then 'ok: Platzhalter werden nicht ausgewertet' else 'FEHLER: Platzhalter in Suche' end;
select case when public.request_friend(pg_temp.id('c')) = 'pending' then 'ok: Anfrage gestellt' else 'FEHLER: Anfrage' end;
-- direkte Schreibzugriffe sind gesperrt
insert into public.friendships (requester, addressee, status) values (pg_temp.id('b'), pg_temp.id('d'), 'accepted');
select pg_temp.als('d');
select case when (select count(*) from public.friendships) = 0 then 'ok: D sieht fremde Freundschaften nicht' else 'FEHLER: D sieht Freundschaften' end;
select public.respond_friend(pg_temp.id('b'), true);
select pg_temp.als('c');
select case when (select rel from public.my_people() where id = pg_temp.id('b')) = 'incoming' then 'ok: C sieht Anfrage' else 'FEHLER: Anfrage nicht sichtbar' end;
select public.respond_friend(pg_temp.id('b'), true);
select case when public.is_friend(pg_temp.id('b')) then 'ok: B und C befreundet' else 'FEHLER: Annahme' end;
select case when not public.is_friend(pg_temp.id('d')) then 'ok: C und D nicht befreundet' else 'FEHLER: falsche Freundschaft' end;
-- Gegenseitige Anfrage = sofort Freunde
select public.request_friend(pg_temp.id('a'));
select pg_temp.als('a');
select case when public.request_friend(pg_temp.id('c')) = 'accepted' then 'ok: gegenseitige Anfrage verbindet' else 'FEHLER: gegenseitige Anfrage' end;
select public.request_friend(pg_temp.id('a'));
select pg_temp.als('d');
select public.request_friend(pg_temp.id('d'));

-- ---------- Freundes-Info ----------
select pg_temp.als('b');
insert into public.friend_info (liq) values (5000);
insert into public.friend_info (user_id, liq) values (pg_temp.id('c'), 99);
select pg_temp.als('c');
select case when (select liq from public.my_people() where id = pg_temp.id('b')) = 5000 then 'ok: Freund sieht Vorstreck-Betrag' else 'FEHLER: Freundes-Info' end;
select pg_temp.als('d');
select case when (select count(*) from public.friend_info) = 0 then 'ok: Fremde sehen Freundes-Info nicht' else 'FEHLER: Freundes-Info sichtbar' end;

-- ---------- Pool ----------
select pg_temp.als('b');
insert into public.offers (bank, amount, cond, status) values ('Bank B', 100, 'Konto eröffnen', 'ok');
select case when (select status from public.offers where bank = 'Bank B') = 'review' then 'ok: Meldung landet in der Prüfung' else 'FEHLER: Selbstfreigabe' end;
update public.offers set status = 'ok' where bank = 'Bank B';
insert into public.offers (bank, amount, cond, link) values ('Böse', 1, 'x', 'javascript:alert(1)');
insert into public.offers (bank, amount, cond, link) values ('Böse', 1, 'x', 'https://a.de/"onmouseover=x');
insert into public.offers (bank, amount, cond) values ('Böse', -5, 'x');
insert into public.offers (bank, amount, cond) values (repeat('x', 61), 1, 'x');
insert into public.offers (bank, amount, cond, created_by) values ('Fremd', 1, 'x', pg_temp.id('d'));
reset role;
select case when (select count(*) from public.offers where bank = 'Böse') = 0 then 'ok: ungültige Links und Werte abgelehnt' else 'FEHLER: ungültige Aktion gespeichert' end;
select case when not exists (select 1 from public.offers where created_by = pg_temp.id('d')) then 'ok: Ersteller kann nicht gefälscht werden' else 'FEHLER: falscher Ersteller' end;
select case when (select status from public.offers where bank = 'Bank B') = 'review' then 'ok: Nutzer kann nicht freigeben' else 'FEHLER: Nutzer gibt frei' end;
set role authenticated;
select pg_temp.als('d');
select case when (select count(*) from public.offers) = 0 then 'ok: ungeprüfte Aktionen sind privat' else 'FEHLER: ungeprüft sichtbar' end;
select pg_temp.als('a');
update public.offers set status = 'ok' where bank in ('Bank B', 'Fremd');
insert into public.offers (bank, amount, cond, status, ref_limit) values ('Bank A', 50, 'Depot', 'ok', 1);
select case when (select count(*) from public.offers where status = 'ok') = 2 then 'ok: Admin gibt frei und legt an' else 'FEHLER: Admin-Freigabe' end;
reset role; set role anon; select pg_temp.als('');
select case when (select count(*) from public.offers) = 2 then 'ok: Freigegebene sind öffentlich' else 'FEHLER: anon Pool' end;
insert into public.offers (bank, amount, cond) values ('Anon', 1, 'x');
select 'FEHLER: anon ruft Ranking' from public.friends_ranking();
select 'FEHLER: anon sucht' from public.search_people('Anna');
reset role; set role authenticated;

-- ---------- Zinsen ----------
select pg_temp.als('b');
insert into public.rates (bank, rate) values ('Hack', 9);
select pg_temp.als('a');
insert into public.rates (bank, rate, months) values ('Tagesgeld A', 3.1, 6);
reset role; set role anon;
select case when (select count(*) from public.rates) = 1 then 'ok: Zinsen nur vom Admin, für alle lesbar' else 'FEHLER: Zinsen' end;
reset role; set role authenticated;

-- ---------- Geschafft + Werbelinks ----------
select pg_temp.als('b');
insert into public.ref_links (offer_id, code) select id, 'B-CODE' from public.offers where bank = 'Bank A';
select case when (select count(*) from public.ref_links) = 0 then 'ok: Werbelink erst nach eigenem Abschluss' else 'FEHLER: Werbelink ohne Abschluss' end;
insert into public.openings (user_id, offer_id) select pg_temp.id('d'), id from public.offers where bank = 'Bank B';
select case when (select count(*) from public.openings) = 0 then 'ok: Eröffnung nur für sich selbst' else 'FEHLER: Eröffnung für andere' end;
insert into public.openings (offer_id) select id from public.offers where bank = 'Bank B';
insert into public.ref_links (offer_id, code) select id, 'B-OPEN' from public.offers where bank = 'Bank B';
select case when (select count(*) from public.ref_links where code = 'B-OPEN') = 1 then 'ok: Werbelink nach Eröffnung geteilt' else 'FEHLER: Werbelink nach Eröffnung' end;
delete from public.ref_links where code = 'B-OPEN';
select pg_temp.als('a');
select case when (select count(*) from public.openings) = 0 then 'ok: Eröffnungen anderer unsichtbar' else 'FEHLER: fremde Eröffnungen sichtbar' end;
select pg_temp.als('b');
insert into public.completions (offer_id) select id from public.offers where bank = 'Bank A';
insert into public.completions (user_id, offer_id) select pg_temp.id('d'), id from public.offers where bank = 'Bank B';
insert into public.ref_links (offer_id, code) select id, 'B-CODE' from public.offers where bank = 'Bank A';
select case when (select count(*) from public.ref_links) = 1 then 'ok: Werbelink nach Abschluss geteilt' else 'FEHLER: Werbelink teilen' end;
select pg_temp.als('a');
insert into public.completions (offer_id) select id from public.offers where bank = 'Bank A';
insert into public.ref_links (offer_id, code) select id, 'DEV-CODE' from public.offers where bank = 'Bank A';
select pg_temp.als('d');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Bank A'))) = 1
  then 'ok: Fremde sehen nur den Entwickler-Link' else 'FEHLER: fremde Werbelinks sichtbar' end;
select case when (select count(*) from public.completions) = 0 then 'ok: Fremde sehen keine Abschlüsse' else 'FEHLER: Abschlüsse sichtbar' end;
-- D versucht B's Link zu nutzen (nicht befreundet)
insert into public.ref_uses (offer_id, ref_id) select l.offer_id, l.id from public.ref_links l where l.code = 'DEV-CODE';
select case when (select count(*) from public.ref_uses) = 1 then 'ok: Entwickler-Link nutzbar' else 'FEHLER: Entwickler-Link' end;
select pg_temp.als('c');
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Bank A'))) = 2
  then 'ok: Freund sieht Freundes- und Entwickler-Link' else 'FEHLER: ref_choices' end;
-- Werbelimit 1: der Entwickler-Link ist durch D belegt
insert into public.ref_uses (offer_id, ref_id) select l.offer_id, l.id from public.ref_links l where l.code = 'DEV-CODE';
select case when (select count(*) from public.ref_uses) = 0 then 'ok: Werbelimit greift' else 'FEHLER: Werbelimit' end;
insert into public.ref_uses (offer_id, ref_id) select l.offer_id, l.id from public.ref_links l where l.code = 'B-CODE';
select case when (select count(*) from public.ref_uses) = 1 then 'ok: Freundes-Link genutzt' else 'FEHLER: Freundes-Link' end;
select case when (select used from public.ref_choices((select id from public.offers where bank = 'Bank A')) where code = 'B-CODE') = 1
  then 'ok: belegte Plätze gezählt' else 'FEHLER: Zählung' end;
update public.ref_uses set status = 'done';
select case when (select count(*) from public.ref_uses where status = 'done') = 0 then 'ok: Erfolg erst nach eigenem Abschluss' else 'FEHLER: Erfolg ohne Abschluss' end;
select pg_temp.als('b');
update public.ref_links set code = 'NEU', user_id = pg_temp.id('d') where code = 'B-CODE';
reset role;
select case when (select user_id from public.ref_links where code = 'B-CODE') = pg_temp.id('b') then 'ok: Besitzer eines Links unveränderlich' else 'FEHLER: Link umgeschrieben' end;
set role authenticated;

-- ---------- Chat ----------
select pg_temp.als('b');
insert into public.messages (offer_id, scope, body) select id, 'friends', 'Tipp für Freunde' from public.offers where bank = 'Bank A';
insert into public.messages (offer_id, scope, body) select id, 'public', 'Öffentlicher Tipp' from public.offers where bank = 'Bank A';
insert into public.messages (offer_id, scope, body, user_id) select id, 'public', 'gefälscht', pg_temp.id('d') from public.offers where bank = 'Bank A';
insert into public.messages (offer_id, scope, body) select id, 'public', '   ' from public.offers where bank = 'Bank A';
select pg_temp.als('d');
select case when (select count(*) from public.messages) = 1 then 'ok: Fremde sehen nur öffentliche Nachrichten' else 'FEHLER: Chat-Sichtbarkeit' end;
delete from public.messages;
select pg_temp.als('c');
select case when (select count(*) from public.messages) = 2 then 'ok: Freunde sehen beide' else 'FEHLER: Freundes-Chat' end;
insert into public.message_thanks (message_id) select id from public.messages where body = 'Tipp für Freunde';
select pg_temp.als('b');
insert into public.message_thanks (message_id) select id from public.messages where body = 'Öffentlicher Tipp';
reset role;
select case when (select count(*) from public.messages where user_id = pg_temp.id('b')) = 2 then 'ok: Absender erzwungen, leere abgelehnt, Fremde löschen nicht' else 'FEHLER: Chat-Schreiben' end;
select case when (select count(*) from public.message_thanks) = 1 then 'ok: kein Selbst-Danke' else 'FEHLER: Selbst-Danke' end;
set role authenticated;
-- Anderes Thema: Nachricht ohne Aktion, Sichtbarkeit wie sonst auch
select pg_temp.als('b');
insert into public.messages (offer_id, scope, body) values (null, 'friends', 'Allgemeine Frage');
select pg_temp.als('d');
select case when (select count(*) from public.messages where offer_id is null) = 0 then 'ok: Allgemeine Freundes-Frage für Fremde unsichtbar' else 'FEHLER: Allgemeiner Chat sichtbar' end;
select pg_temp.als('c');
select case when (select count(*) from public.messages where offer_id is null) = 1 then 'ok: Allgemeine Frage für Freunde sichtbar' else 'FEHLER: Allgemeiner Chat' end;
select pg_temp.als('b');
delete from public.messages where offer_id is null;
reset role;
select case when (select count(*) from public.messages where offer_id is null) = 0 then 'ok: Allgemeine Frage löschbar' else 'FEHLER: Allgemeine Frage nicht gelöscht' end;
set role authenticated;
-- Spam-Bremse
select pg_temp.als('c');
do $$ begin for i in 1..25 loop
  begin
    insert into public.messages (offer_id, scope, body) select id, 'public', 'spam ' || i from public.offers where bank = 'Bank A';
  exception when others then null; end;
end loop; end $$;
reset role;
select case when (select count(*) from public.messages where user_id = pg_temp.id('c')) = 20 then 'ok: Spam-Bremse im Chat' else 'FEHLER: Spam-Bremse' end;
set role authenticated;

-- ---------- Ranking ----------
select pg_temp.als('b');
select case when (select count(*) from public.friends_ranking()) = 2 then 'ok: Ranking zeigt mich und Freunde' else 'FEHLER: Ranking-Personen' end;
select case when (select score from public.friends_ranking() where id = pg_temp.id('b')) = 3 + 2 + 3 + 2
  then 'ok: Punkte stimmen' else 'FEHLER: Punkte ' || (select score from public.friends_ranking() where id = pg_temp.id('b')) end;
select pg_temp.als('d');
select case when (select count(*) from public.friends_ranking()) = 1 then 'ok: Fremde nicht im Ranking' else 'FEHLER: Ranking fremd' end;

-- ---------- Meldungen an den Admin ----------
insert into public.reports (category, body) values ('Fehler', 'Etwas klemmt');
insert into public.reports (category, body, user_id) values ('Fehler', 'gefälscht', pg_temp.id('b'));
select pg_temp.als('b');
select case when (select count(*) from public.reports) = 0 then 'ok: fremde Meldungen privat' else 'FEHLER: Meldungen sichtbar' end;
select pg_temp.als('a');
select case when (select count(*) from public.reports where not done) = 1 then 'ok: Admin sieht Meldung' else 'FEHLER: Admin-Meldungen' end;
update public.reports set done = true;
select pg_temp.als('d');
update public.reports set body = 'geändert';
reset role;
select case when (select body from public.reports) = 'Etwas klemmt' and (select done from public.reports) then 'ok: Meldungen nicht änderbar' else 'FEHLER: Meldung geändert' end;

-- ---------- Profile: Admin-Spalte ----------
set role authenticated;
select pg_temp.als('b');
update public.profiles set is_admin = true where id = auth.uid();
reset role;
select case when not (select is_admin from public.profiles where first_name = 'Ben') then 'ok: kein Selbst-Admin' else 'FEHLER: Selbst-Admin' end;

-- ---------- Entfolgen, Konto löschen ----------
set role authenticated;
select pg_temp.als('c');
select public.remove_friend(pg_temp.id('b'));
select case when not public.is_friend(pg_temp.id('b')) then 'ok: Entfolgen' else 'FEHLER: Entfolgen' end;
select case when (select count(*) from public.ref_choices((select id from public.offers where bank = 'Bank A')) where code = 'B-CODE') = 0
  then 'ok: nach Entfolgen kein Zugriff mehr' else 'FEHLER: Zugriff nach Entfolgen' end;
select pg_temp.als('b');
select public.delete_my_account();
reset role;
select case when not exists (select 1 from public.ref_links where code = 'B-CODE')
  and not exists (select 1 from public.messages where user_id = pg_temp.id('b'))
  and (select created_by from public.offers where bank = 'Bank B') is null
  then 'ok: Konto löschen entfernt Community-Daten, Aktionen bleiben' else 'FEHLER: Löschen' end;

-- ---------- Funktionen: fester search_path ----------
select case when count(*) = 0 then 'ok: alle security-definer-Funktionen mit festem search_path'
  else 'FEHLER: ohne search_path: ' || string_agg(proname, ', ') end
from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
  and not exists (select 1 from unnest(proconfig) c where c like 'search_path=%');
-- ---------- Jede Tabelle hat RLS ----------
select case when count(*) = 0 then 'ok: alle Tabellen mit Zugriffsregeln'
  else 'FEHLER: ohne RLS: ' || string_agg(relname, ', ') end
from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity;
-- ---------- SQL-Editor (ohne angemeldete Person) darf direkt freigeben ----------
reset role;
select set_config('request.jwt.claim.sub', '', false);
insert into public.offers (bank, amount, cond, status) values ('Direkt', 10, 'x', 'ok');
select case when (select status from public.offers where bank = 'Direkt') = 'ok' then 'ok: Admin-Eintrag im SQL-Editor bleibt freigegeben' else 'FEHLER: SQL-Editor-Eintrag' end;
