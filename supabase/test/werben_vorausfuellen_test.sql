-- Prüft 0017: Angaben der Bank füllen nur vor, die eigene Angabe geht vor. Jede Zeile "FEHLER" bedeutet ein Problem.
\set ON_ERROR_STOP 0
\set QUIET 1
insert into auth.users values ('00000000-0000-0000-0000-0000000000b1', 'b@x.de'), ('00000000-0000-0000-0000-0000000000c1', 'c@x.de');
insert into public.profiles (id, first_name, last_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'Ben', 'B'), ('00000000-0000-0000-0000-0000000000c1', 'Cara', 'C');
insert into public.bank_info (bank, ref_kind, ref_max, ref_period) values ('ING', 'link', 10, 'jahr'), ('Postbank', 'nachtraeglich', 10, 'jahr');
create function pg_temp.regel(u text, b text) returns text language sql as $$
  select x.kind || '/' || coalesce(x.max_n::text, '-') || '/' || x.period
  from public.ref_rule(('00000000-0000-0000-0000-0000000000' || u || '1')::uuid, b) x $$;

select case when pg_temp.regel('b', 'ING') = 'link/10/jahr' then 'ok: ohne eigene Angabe gilt die Vorgabe der Bank' else 'FEHLER: Vorgabe der Bank: ' || pg_temp.regel('b', 'ING') end;

insert into public.bank_refs (user_id, bank, code) values ('00000000-0000-0000-0000-0000000000b1', 'ING', 'https://ing.example/b');
select case when pg_temp.regel('b', 'ING') = 'link/10/jahr' then 'ok: Link gespeichert, Limit weiter von der Bank' else 'FEHLER: Link ohne eigenes Limit' end;

update public.bank_refs set own_max = 0 where bank = 'ING';
select case when pg_temp.regel('b', 'ING') = 'link/0/jahr' then 'ok: selbst „unbegrenzt“ gewählt' else 'FEHLER: eigenes unbegrenzt' end;

update public.bank_refs set own_max = 4, own_period = 'monat' where bank = 'ING';
select case when pg_temp.regel('b', 'ING') = 'link/4/monat' then 'ok: eigenes Limit geht vor' else 'FEHLER: eigenes Limit' end;

update public.bank_refs set own_kind = 'einzeln' where bank = 'ING';
select case when pg_temp.regel('b', 'ING') like 'einzeln/%' then 'ok: eigene Werbe-Art geht vor' else 'FEHLER: eigene Werbe-Art' end;

select case when pg_temp.regel('c', 'ING') = 'link/10/jahr' then 'ok: andere Werber behalten die Vorgabe' else 'FEHLER: Vorgabe für andere' end;

-- Ohne Link nur, wenn die gültige Art keinen braucht
insert into public.bank_refs (user_id, bank, code) values ('00000000-0000-0000-0000-0000000000c1', 'Postbank', '');
select case when exists (select 1 from public.bank_refs where bank = 'Postbank') then 'ok: Bank ohne Link braucht keinen' else 'FEHLER: Postbank ohne Link' end;
update public.bank_refs set own_kind = 'link' where bank = 'Postbank';
select case when (select own_kind from public.bank_refs where bank = 'Postbank') is null then 'ok: selbst „Link für alle“ gewählt: Link ist Pflicht' else 'FEHLER: Link für alle ohne Link' end;
