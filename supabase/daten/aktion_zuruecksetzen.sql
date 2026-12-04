-- Eine Aktion für EIN Konto zurücksetzen, z. B. wenn sie nur zum Ausprobieren durchgeklickt wurde:
-- entfernt die Aktion aus den gespeicherten Daten (und damit das Verdiente), die Punkte für „geschafft“,
-- den gewählten Werber und den eigenen Werbelink. Andere Konten und die Aktion im Pool bleiben unberührt.
-- Supabase → SQL Editor → einfügen → in Zeile 10 die E-Mail des Kontos eintragen → Run.
-- Für eine andere Bank überall 'Deutsche Bank' ersetzen.
-- Danach die App einmal schließen und neu öffnen, dann holt sie sich den bereinigten Stand.

begin;
create temp table ziel on commit drop as
  select id from auth.users where lower(email) = lower('DEINE-EMAIL@BEISPIEL.DE');
create temp table db_aktion on commit drop as
  select id from public.offers where bank = 'Deutsche Bank';

-- Punkte: "Aktion geschafft" zählt 3 Ranking-Punkte
delete from public.completions where user_id in (select id from ziel) and offer_id in (select id from db_aktion);
-- gewählter Werber für diese Aktion
delete from public.ref_uses where user_id in (select id from ziel) and offer_id in (select id from db_aktion);
-- eigener Werbelink für diese Aktion (nur, wenn ihn noch niemand benutzt hat)
delete from public.ref_links l where l.user_id in (select id from ziel) and l.offer_id in (select id from db_aktion)
  and not exists (select 1 from public.ref_uses u where u.ref_id = l.id);
-- die Aktion selbst aus deinen gespeicherten Daten (daraus rechnet die App auch das Verdiente)
update public.user_state s
set data = jsonb_set(s.data, '{items}', coalesce((
      select jsonb_agg(i) from jsonb_array_elements(s.data->'items') i
      where coalesce(i->>'bank', '') <> 'Deutsche Bank'
        and coalesce(i->>'poolId', '') not in (select id::text from db_aktion)), '[]'::jsonb)),
    version = s.version + 1
where s.user_id in (select id from ziel);

-- Kontrolle: muss "1 | 0 | 0" zeigen (1 Konto gefunden, keine DB-Aktion, keine DB-Punkte)
select (select count(*) from ziel) as konto_gefunden,
       (select count(*) from public.user_state s, jsonb_array_elements(s.data->'items') i
          where s.user_id in (select id from ziel) and i->>'bank' = 'Deutsche Bank') as db_aktionen,
       (select count(*) from public.completions c where c.user_id in (select id from ziel) and c.offer_id in (select id from db_aktion)) as db_punkte;
commit;
