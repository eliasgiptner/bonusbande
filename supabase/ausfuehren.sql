-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0012_werbelink_ab_eroeffnung.sql
-- ============================================================
-- Eigenen Werbelink schon teilen, sobald das Konto eröffnet ist (nicht erst nach der Prämie).
-- Kann gefahrlos mehrfach laufen.
--
-- openings: „Konto eröffnet“ je Person und Aktion. Wie completions trägt das jede Person selbst ein;
-- niemand sonst sieht es. Bringt keine Punkte im Ranking (das bleibt bei completions).
create table if not exists public.openings (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  offer_id   uuid not null references public.offers (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);
alter table public.openings enable row level security;
drop policy if exists "Eröffnet: eigene sehen" on public.openings;
create policy "Eröffnet: eigene sehen" on public.openings
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Eröffnet: eigene eintragen" on public.openings;
create policy "Eröffnet: eigene eintragen" on public.openings
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Eröffnet: eigene löschen" on public.openings;
create policy "Eröffnet: eigene löschen" on public.openings
  for delete to authenticated using (user_id = auth.uid());
revoke all on public.openings from anon, authenticated;
grant select, delete on public.openings to authenticated;
grant insert (offer_id) on public.openings to authenticated;

-- Werbelink teilen: nach der Eröffnung oder nach der Prämie
drop policy if exists "Werbelinks: teilen nach Erfolg" on public.ref_links;
drop policy if exists "Werbelinks: teilen nach Eröffnung" on public.ref_links;
create policy "Werbelinks: teilen nach Eröffnung" on public.ref_links
  for insert to authenticated
  with check (user_id = auth.uid()
    and (exists (select 1 from public.completions c where c.user_id = auth.uid() and c.offer_id = ref_links.offer_id)
      or exists (select 1 from public.openings e where e.user_id = auth.uid() and e.offer_id = ref_links.offer_id)));


-- ============================================================
-- supabase/migrations/0013_werber_praemie.sql
-- ============================================================
-- Prämio · Werber-Prämie: Wann bekommt der Werber sein Geld, und erinnert ihn die App daran?
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Leer (null) heißt immer: steht nicht in den Bedingungen.
--
-- Je Aktion (offers):
--   ref_bonus  Werber-Prämie in €
--   ref_when   wann die geworbene Person genug getan hat: 'eroeffnung' (Konto eröffnet),
--              'bedingungen' (ihre Bedingungen erfüllt) oder 'praemie' (ihre Prämie bekommen)
--   ref_parts  Bausteine, die die geworbene Person ZUSÄTZLICH erfüllen muss, damit der Werber seine
--              Prämie bekommt. Nur was ihre eigenen Bedingungen nicht schon abdecken; sonst leer.
--   ref_days   so viele Tage danach zahlt die Bank die Werber-Prämie
-- Je Werbung (ref_uses):
--   ref_ok_at  an diesem Tag hat die geworbene Person alles für die Werber-Prämie erfüllt (trägt sie selbst ein)

alter table public.offers add column if not exists ref_bonus integer;
alter table public.offers add column if not exists ref_when  text;
alter table public.offers add column if not exists ref_parts jsonb;
alter table public.offers add column if not exists ref_days  integer;
alter table public.offers drop constraint if exists offers_ref_ok;
alter table public.offers add constraint offers_ref_ok check (
  (ref_bonus is null or ref_bonus between 0 and 100000)
  and (ref_when is null or ref_when in ('eroeffnung', 'bedingungen', 'praemie'))
  and (ref_days is null or ref_days between 0 and 730)
  and public.offer_parts_ok(ref_parts)
);
grant insert (ref_bonus, ref_when, ref_parts, ref_days) on public.offers to authenticated;
grant update (ref_bonus, ref_when, ref_parts, ref_days) on public.offers to authenticated;

alter table public.ref_uses add column if not exists ref_ok_at date;
grant update (ref_ok_at) on public.ref_uses to authenticated;

-- Ich bin der Werber: wer hat mich gewählt, und wann ist meine Werber-Prämie fällig?
drop function if exists public.my_referrals();
create function public.my_referrals()
returns table (user_id uuid, offer_id uuid, bank text, kind text, status text, created_at timestamptz,
               opened_at date, reported_at timestamptz, claim_until date,
               ref_ok_at date, ref_bonus integer, ref_when text, ref_days integer)
language sql stable security definer set search_path = '' as $$
  select u.user_id, u.offer_id, o.bank, public.ref_kind_of(l.id), u.status, u.created_at, u.opened_at, u.reported_at,
         case when u.opened_at is not null and x.claim_months is not null
              then (u.opened_at + make_interval(months => x.claim_months))::date end,
         u.ref_ok_at, o.ref_bonus, o.ref_when, o.ref_days
  from public.ref_uses u
  join public.ref_links l on l.id = u.ref_id
  join public.offers o on o.id = u.offer_id
  cross join lateral public.ref_rule(l.user_id, o.bank) x
  where l.user_id = auth.uid()
    and (public.is_friend(u.user_id) or public.ref_kind_of(l.id) = 'nachtraeglich')
  order by u.created_at desc
  limit 300
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- Erinnerungen am Morgen (wie 0005), dazu: Werber-Prämie sollte da sein
-- (einen Tag nach ref_ok_at + ref_days, zur Sicherheit).
create or replace function public.push_due_reminders(p_today date default (now() at time zone 'Europe/Berlin')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  d date;
  t text;
  b text;
begin
  for r in
    select s.user_id, it.value as a
    from public.user_state s
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data -> 'items') = 'array' then s.data -> 'items' else '[]'::jsonb end) it
    where exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
  loop
    begin
      d := null; t := null;
      b := coalesce(nullif(left(r.a ->> 'bank', 60), ''), 'Deine Aktion');
      case r.a ->> 'stage'
        when '0' then d := (r.a ->> 'open')::date;
          if d = p_today then t := 'Heute letzter Tag: Kontoeröffnung abschließen';
          elsif d = p_today + 1 then t := 'Morgen letzter Tag: Kontoeröffnung abschließen'; end if;
        when '1' then d := (r.a ->> 'frist')::date;
          if d = p_today then t := 'Heute letzter Tag: Bedingungen erfüllen';
          elsif d = p_today + 1 then t := 'Morgen letzter Tag: Bedingungen erfüllen'; end if;
        when '2' then d := (r.a ->> 'payout')::date;
          if d = p_today then t := 'Prüfe, ob die Prämie da ist'; end if;
        when '3' then d := (r.a ->> 'cancel')::date;
          if d = p_today then t := 'Ab heute kannst du kündigen'; end if;
        else null;
      end case;
    exception when others then t := null;  -- kaputtes Datum: überspringen
    end;
    if t is not null then
      perform public.push_enqueue(r.user_id,
        'due:' || coalesce(r.a ->> 'id', b) || ':' || (r.a ->> 'stage') || ':' || p_today,
        b, t, '/?tab=cal');
      n := n + 1;
    end if;
  end loop;

  for r in
    select l.user_id as werber, u.user_id as geworben, o.bank, o.id as offer_id
    from public.ref_uses u
    join public.ref_links l on l.id = u.ref_id
    join public.offers o on o.id = u.offer_id
    where u.ref_ok_at is not null and o.ref_days is not null
      and u.ref_ok_at + o.ref_days + 1 = p_today
      and exists (select 1 from public.push_subscriptions p where p.user_id = l.user_id)
  loop
    perform public.push_enqueue(r.werber,
      'werber:' || r.geworben || ':' || r.offer_id || ':' || p_today,
      left(r.bank, 60), 'Deine Werber-Prämie für ' || public.push_first_name(r.geworben) || ' sollte da sein. Schau nach.', '/?tab=acc');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.push_due_reminders(date) from public, anon, authenticated;


-- ============================================================
-- supabase/daten/werber_praemien_2026-12.sql
-- ============================================================
-- Werber-Prämien je Aktion (Felder aus 0013_werber_praemie.sql), abgerufen am 05.12.2026.
-- Erst ausführen, wenn 0013_werber_praemie.sql gelaufen ist. Kann gefahrlos mehrfach laufen.
-- Leer (null) = nicht sicher belegt. ref_parts = nur, was die geworbene Person ZUSÄTZLICH zu ihren
-- eigenen Bedingungen erfüllen muss.
--
-- Quellen (Bank-Seiten, wenn nicht anders gesagt):
--   Commerzbank         commerzbank.de/hilfe/digital-banking/kunden-werben-kunden/: „GiroKonto: 100 € Prämie“;
--                       Geworbener nutzt das Konto 3 Monate aktiv („mind. 5 monatliche Buchungen über je 25€“), wie in
--                       der eigenen Aktion. Gutschrift „ca. 12–15 Wochen nach Eingang des Produktantrags“; die
--                       Bedingungen dauern 3 Monate, also rund 2 Wochen danach (ref_days abgeleitet).
--   Postbank            postbank.de/…/girokonten/freundschaftswerbung.html (Stand 1. Januar 2026): 25 € je Girokonto;
--                       Geworbener: „ein einmaliger Mindesteingang von 500 Euro innerhalb von 8 Wochen nach Abschluss“
--                       (die eigene Aktion verlangt keinen Geldeingang). Prämie „nach ca. 4 Wochen“.
--   Deutsche Bank       deutsche-bank.de/pfb/data/docs/kunden-empfehlen-kunden-praemienangebot-deutsche-bank.pdf
--                       (Formular, Stand 09/21): 30 € aufs Konto (oder Sachprämie), bei AktivKonto/BestKonto
--                       „Mindesteinlage / -eingang 500 Euro“, Prämie „nach ca. 4 Wochen“. 30 € bestätigen auch
--                       praemien-programme.de (Stand 10/2026) und kontofinder.de.
--   1822direkt          1822direkt.de/service/kunden-werben-kunden/girodirekt-weiterempfehlen/: „GiroDirekt
--                       weiterempfehlen und 130 € sichern“. Bedingungen und Auszahlung stehen dort nicht: leer.
--   Berliner Volksbank  berliner-volksbank.de/privatkunden/kunden-werben-kunden.html (Teilnahmebedingungen Stand
--                       07.10.2026): 100 € je Weiterempfehlung (Girokonto, Konto blauorange); zählt, sobald der
--                       Vertrag zustande kommt. „dauert es 6 bis 8 Wochen, bis die Prämie ausgezahlt wird“.
--   UmweltBank          umweltbank.de/service/freunde-werben/ (Stand 05.06.2026): 50 € fürs Girokonto; Geworbener
--                       nutzt es 3 Monate aktiv (5 Buchungen je Monat oder 15 insgesamt) und willigt in Anrufe/E-Mails
--                       ein (3 Monate nicht widerrufen). Gutschrift „innerhalb von 4 Wochen nach Erfüllung“.
--   BBBank              bbbank.de/privatkunden/girokonto/kunden-werben-kunden.html (Aktionsstart 01.07.2026): 100 € für
--                       BBBank-Girokonto/Junges Konto; 3 Geldeingänge je 500 € und 2 Lastschriften in den ersten
--                       3 Monaten (wie die eigene Aktion). Auszahlung „bis zu 8 Wochen“ nach Erfüllung.
--   PSD RheinNeckarSaar psd-rheinneckarsaar.de/ihre-psd-bank/kunden-werben-kunden.html: 50 € fürs erste
--                       Gehaltsgirokonto; „im Folgemonat nach dem ersten Gehaltseingang“ (wie die eigene Bedingung).
--   BBVA                bbva.de/privat/aktionen/freunde-werben.html (laut Suchauszug, Seite blockt Abrufe): 30 € je
--                       Freund, Geworbener zahlt innerhalb von 90 Tagen mit der Debitkarte (wie die eigene Aktion).
--                       Wann die Bank zahlt: nicht belegt.
-- Nicht eingetragen (nicht sicher belegt oder widersprüchlich): ING (75 € galten laut mehreren Seiten nur bis
-- 30.11.2026, Bank-Seite blockt), comdirect (75 € nur für Werbungen bis 15.12.2026, Bank-Seite ohne Inhalt),
-- Consorsbank (30 € oder 100 €, Bank-Seite blockt), DKB (Aktion ist eine Kreditkarte, Werben gilt fürs Girokonto),
-- Volkswagen Bank (kein Werbeprogramm auf der Bank-Seite gefunden).

update public.offers o set ref_bonus = f.rb, ref_when = f.rw, ref_days = f.rd, ref_parts = f.rp::jsonb
from (values
  -- Bank,                     Aktion bis,   Prämie, wann,         Tage, zusätzliche Bausteine
  ('Commerzbank',              null,         100,    'bedingungen', 14,   null),
  ('Postbank',                 '2026-12-30', 25,     'eroeffnung',  28,
   '[{"t":"geld","n":1,"min":500,"txt":"Einmal mindestens 500 € innerhalb von 8 Wochen nach der Eröffnung."}]'),
  ('Deutsche Bank',            '2026-12-31', 30,     'eroeffnung',  28,
   '[{"t":"geld","n":1,"min":500,"txt":"Mindesteinlage bzw. -eingang 500 € (AktivKonto, BestKonto)."}]'),
  ('1822direkt',               '2026-12-07', 130,    null,          null, null),
  ('Berliner Volksbank',       '2026-12-16', 100,    'eroeffnung',  56,   null),
  ('Berliner Volksbank',       '2027-01-28', 100,    'eroeffnung',  56,   null),
  ('UmweltBank',               null,         50,     'eroeffnung',  28,
   '[{"t":"trans","n":15,"bis_m":3,"txt":"In den ersten 3 Monaten 5 Buchungen je Monat oder 15 insgesamt."},
     {"t":"einw","n":1,"txt":"Anrufe und E-Mails zu Produkten der UmweltBank erlauben, 3 Monate nicht widerrufen."}]'),
  ('BBBank',                   null,         100,    'bedingungen', 56,   null),
  ('PSD Bank RheinNeckarSaar', '2026-12-31', 50,     'bedingungen', 31,   null),
  ('BBVA',                     '2026-12-31', 30,     'bedingungen', null, null)
) as f(bank, until, rb, rw, rd, rp)
where o.bank = f.bank and o.valid_until is not distinct from f.until::date;

