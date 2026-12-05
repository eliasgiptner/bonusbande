-- Prämio · Einheitliche Angaben je Aktion: wer darf mitmachen, was gibt es, was ist beim Antrag wichtig
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Leer (null) heißt immer: steht nicht in den Bedingungen bzw. noch nicht geprüft. Anleitung: docs/ANGEBOTE.md
--
-- Wer darf mitmachen
--   lock_never   true: nur wer noch nie Kunde der Bank war (lock_months gilt dann nicht)
--   lock_scope   'konto': die Sperre gilt nur für ein früheres Girokonto; 'alle': für jedes Produkt (auch Depot, Tagesgeld, Karte)
--   lock_banks   weitere Banken, deren Kunden ausgeschlossen sind, durch Komma getrennt
--   lock_group   true: Kunden der anderen Banken derselben Gruppe sind ausgeschlossen (z. B. comdirect bei der
--                Commerzbank; Gruppen in src/lib/banks.js); false: ausdrücklich nicht; null: steht nicht da
--   resident_de  true: Wohnsitz (und meist Steuerpflicht) in Deutschland nötig
--   product      für welches Konto die Aktion gilt, z. B. „Giro pur, Giro plus“ (nicht fürs Basiskonto)
-- Was du bekommst
--   payout_kind  'geld' | 'gutschein' | 'punkte' | 'zins' | 'sache'; amount ist immer der Wert in Euro
--   payout_note  z. B. „Amazon-Gutschein“, „Miles & More Meilen“
-- Wichtig beim Antrag
--   promo_code   Aktionscode, der beim Antrag eingegeben werden muss
--   open_via     'online' | 'filiale': nur dieser Weg zählt
--   ident        'video' | 'post' | 'eid': nur diese Legitimation zählt
--   ref_combo    false: nicht mit Kunden werben Kunden kombinierbar; true: ausdrücklich kombinierbar
--   source, checked_at  Quelle (https) und Prüfdatum
--
-- Bausteine (offers.parts) bekommen zwei Felder: sum (Summe in €; mit "mon" je Monat) und fremd (nicht von eigenen Konten).

alter table public.offers add column if not exists lock_never  boolean not null default false;
alter table public.offers add column if not exists lock_scope  text;
alter table public.offers add column if not exists lock_banks  text;
alter table public.offers add column if not exists lock_group  boolean;
alter table public.offers add column if not exists resident_de boolean;
alter table public.offers add column if not exists product     text;
alter table public.offers add column if not exists payout_kind text;
alter table public.offers add column if not exists payout_note text;
alter table public.offers add column if not exists promo_code  text;
alter table public.offers add column if not exists open_via    text;
alter table public.offers add column if not exists ident       text;
alter table public.offers add column if not exists ref_combo   boolean;
alter table public.offers add column if not exists source      text;
alter table public.offers add column if not exists checked_at  date;

alter table public.offers drop constraint if exists offers_details_ok;
alter table public.offers add constraint offers_details_ok check (
  (lock_scope is null or lock_scope in ('konto', 'alle'))
  and (lock_banks is null or char_length(lock_banks) <= 200)
  and (product is null or char_length(product) <= 120)
  and (payout_kind is null or payout_kind in ('geld', 'gutschein', 'punkte', 'zins', 'sache'))
  and (payout_note is null or char_length(payout_note) <= 100)
  and (promo_code is null or (char_length(promo_code) between 1 and 60 and promo_code !~ '[[:space:]]'))
  and (open_via is null or open_via in ('online', 'filiale'))
  and (ident is null or ident in ('video', 'post', 'eid'))
  and (source is null or (char_length(source) <= 500 and source ~* '^https://[^[:space:]"''<>]+$'))
);

grant insert (lock_never, lock_scope, lock_banks, lock_group, resident_de, product, payout_kind, payout_note, promo_code,
              open_via, ident, ref_combo, source, checked_at) on public.offers to authenticated;
grant update (lock_never, lock_scope, lock_banks, lock_group, resident_de, product, payout_kind, payout_note, promo_code,
              open_via, ident, ref_combo, source, checked_at) on public.offers to authenticated;

-- Bausteine: neue Felder sum und fremd erlauben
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
      if not (k = any (array['t','n','mon','je','folge','min','sum','fremd','ab_m','bis_m','bis','txt','opt','amt'])) then return false; end if;
    end loop;
    if e ? 'n' and (jsonb_typeof(e->'n') <> 'number' or (e->>'n')::numeric not between 1 and 100) then return false; end if;
    if e ? 'je' and (jsonb_typeof(e->'je') <> 'number' or (e->>'je')::numeric not between 1 and 100) then return false; end if;
    if e ? 'min' and (jsonb_typeof(e->'min') <> 'number' or (e->>'min')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'sum' and (jsonb_typeof(e->'sum') <> 'number' or (e->>'sum')::numeric not between 0 and 1000000) then return false; end if;
    if e ? 'fremd' and jsonb_typeof(e->'fremd') <> 'boolean' then return false; end if;
    if e ? 'ab_m' and (jsonb_typeof(e->'ab_m') <> 'number' or (e->>'ab_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'bis_m' and (jsonb_typeof(e->'bis_m') <> 'number' or (e->>'bis_m')::numeric not between 1 and 60) then return false; end if;
    if e ? 'amt' and (jsonb_typeof(e->'amt') <> 'number' or (e->>'amt')::numeric not between 0 and 100000) then return false; end if;
    if e ? 'bis' and (jsonb_typeof(e->'bis') <> 'string' or e->>'bis' !~ '^\d{4}-\d{2}-\d{2}$') then return false; end if;
    if e ? 'txt' and (jsonb_typeof(e->'txt') <> 'string' or length(e->>'txt') > 200) then return false; end if;
    if e->>'t' = 'sonst' and coalesce(btrim(e->>'txt'), '') = '' then return false; end if;
  end loop;
  return true;
end $$;
