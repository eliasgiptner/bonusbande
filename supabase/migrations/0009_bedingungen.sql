-- Prämio · Bedingungs-Bausteine je Aktion
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- Statt nur „x von n Schritten“ kann eine Aktion eine Liste von Bausteinen haben, z. B.
--   [{"t":"geld","n":2,"mon":true,"folge":true,"min":700,"bis_m":4},{"t":"login","n":1},{"t":"einw","n":1}]
-- Aufbau und Typen: src/lib/parts.js und docs/ANGEBOTE.md. Leer (null) = wie bisher.
-- Der Fortschritt jeder Person bleibt in ihren eigenen Daten (wie bisher die Schritte).

create or replace function public.offer_parts_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare e jsonb; k text;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 12 or length(p::text) > 6000 then return false; end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if not (e->>'t' = any (array['geld','karte','lastschrift','ueberweisung','trans','sparplan','trade','wechsel',
                                 'guthaben','login','einw','karte_ant','sonst'])) then return false; end if;
    for k in select jsonb_object_keys(e) loop
      if not (k = any (array['t','n','mon','je','folge','min','ab_m','bis_m','bis','txt','opt','amt'])) then return false; end if;
    end loop;
    if e ? 'n' and (jsonb_typeof(e->'n') <> 'number' or (e->>'n')::numeric not between 1 and 100) then return false; end if;
    if e ? 'je' and (jsonb_typeof(e->'je') <> 'number' or (e->>'je')::numeric not between 1 and 100) then return false; end if;
    if e ? 'min' and (jsonb_typeof(e->'min') <> 'number' or (e->>'min')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'ab_m' and (jsonb_typeof(e->'ab_m') <> 'number' or (e->>'ab_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'bis_m' and (jsonb_typeof(e->'bis_m') <> 'number' or (e->>'bis_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'amt' and (jsonb_typeof(e->'amt') <> 'number' or (e->>'amt')::numeric not between 0 and 100000) then return false; end if;
    if e ? 'bis' and (jsonb_typeof(e->'bis') <> 'string' or e->>'bis' !~ '^\d{4}-\d{2}-\d{2}$') then return false; end if;
    if e ? 'txt' and (jsonb_typeof(e->'txt') <> 'string' or length(e->>'txt') > 200) then return false; end if;
    if e->>'t' = 'sonst' and coalesce(btrim(e->>'txt'), '') = '' then return false; end if;
  end loop;
  return true;
end $$;

alter table public.offers add column if not exists parts jsonb;
alter table public.offers drop constraint if exists offers_parts_ok;
alter table public.offers add constraint offers_parts_ok check (public.offer_parts_ok(parts));
grant insert (parts), update (parts) on public.offers to authenticated;
