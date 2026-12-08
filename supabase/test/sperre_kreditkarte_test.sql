-- 0018: lock_scope 'karte' (nur eine frühere Kreditkarte zählt) ist erlaubt, Unsinn weiter nicht.
\set ON_ERROR_STOP off
insert into public.offers (bank, cond, status, lock_scope) values ('DKB', 'Erste Visa Kreditkarte', 'ok', 'karte');
insert into public.offers (bank, cond, status, lock_scope) values ('X', 'x', 'ok', 'kredit');
select case when (select string_agg(bank || '/' || lock_scope, ',') from public.offers) = 'DKB/karte'
  then 'ok: lock_scope karte speicherbar, Unsinn abgelehnt' else 'FEHLER: lock_scope karte' end;
