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


-- ============================================================
-- supabase/migrations/0014_werben_pause.sql
-- ============================================================
-- Prämio · Werben pausieren vor der Kündigung, Kündigungslink je Bank.
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
--
-- ref_pauses: Ab diesem Tag bietet die App meine Werbelinks für diese Bank niemandem mehr an
-- (Werber-Auswahl, Profil). So eröffnet niemand über mich, kurz bevor ich das Konto kündige und
-- deshalb keine Werber-Prämie mehr bekomme. Wer meinen Link schon gewählt hat, behält ihn.
-- Die App setzt den Tag selbst (aus „Kündigen ab“ der eigenen Aktion), der Werber kann ihn aufheben.
--
-- bank_info.cancel_url: offizielle Seite der Bank, auf der man das Konto kündigt (vom Prämio-Team).

create table if not exists public.ref_pauses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank        text not null check (char_length(btrim(bank)) between 1 and 80),
  pause_from  date not null,
  updated_at  timestamptz not null default now()
);
create unique index if not exists ref_pauses_user_bank on public.ref_pauses (user_id, public.bank_norm(bank));
alter table public.ref_pauses enable row level security;
drop policy if exists "Werbe-Pause: eigene sehen" on public.ref_pauses;
create policy "Werbe-Pause: eigene sehen" on public.ref_pauses for select to authenticated using (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene anlegen" on public.ref_pauses;
create policy "Werbe-Pause: eigene anlegen" on public.ref_pauses for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene ändern" on public.ref_pauses;
create policy "Werbe-Pause: eigene ändern" on public.ref_pauses for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Werbe-Pause: eigene löschen" on public.ref_pauses;
create policy "Werbe-Pause: eigene löschen" on public.ref_pauses for delete to authenticated using (user_id = auth.uid());
revoke all on public.ref_pauses from anon, authenticated;
grant select, delete on public.ref_pauses to authenticated;
grant insert (bank, pause_from), update (pause_from) on public.ref_pauses to authenticated;

create or replace function public.ref_pauses_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ref_pauses where user_id = new.user_id) >= 60 then
    raise exception 'Zu viele Einträge';
  end if;
  return new;
end $$;
drop trigger if exists ref_pauses_limit on public.ref_pauses;
create trigger ref_pauses_limit before insert on public.ref_pauses for each row execute function public.ref_pauses_limit();

-- Ist das Werben dieser Person für diese Bank gerade pausiert?
create or replace function public.ref_paused(p_user uuid, p_bank text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ref_pauses p
                 where p.user_id = p_user and public.bank_norm(p.bank) = public.bank_norm(p_bank)
                   and p.pause_from <= current_date)
$$;
revoke all on function public.ref_paused(uuid, text) from public, anon;
-- Die Leseregel von bank_refs ruft sie auf, deshalb dürfen angemeldete Nutzer sie ausführen.
grant execute on function public.ref_paused(uuid, text) to authenticated;

-- Wie 0008, dazu: pausierte Links nimmt niemand mehr neu
create or replace function public.ref_has_space(p_ref uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v record; f integer;
begin
  select k.user_id, o.bank, o.ref_limit into v
  from public.ref_links k join public.offers o on o.id = k.offer_id where k.id = p_ref;
  if not found then return false; end if;
  if exists (select 1 from public.ref_uses u where u.ref_id = p_ref and u.user_id = auth.uid()) then return true; end if;
  if public.ref_paused(v.user_id, v.bank) then return false; end if;
  if v.ref_limit > 0 and (select count(*) from public.ref_uses u where u.ref_id = p_ref and u.user_id <> auth.uid()) >= v.ref_limit then
    return false;
  end if;
  f := public.ref_bank_free(v.user_id, v.bank, auth.uid());
  return f is null or f > 0;
end $$;

-- Wie 0008, dazu: pausierte Links fehlen in der Auswahl (außer dem eigenen und dem schon gewählten)
create or replace function public.ref_choices(p_offer uuid)
returns table (ref_id uuid, user_id uuid, code text, used integer, done integer, is_dev boolean, from_bank boolean,
               kind text, free integer, claim_months integer, note text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if auth.uid() is null then return; end if;
  insert into public.ref_links (offer_id, user_id, code, from_bank)
  select o.id, b.user_id, b.code, true
  from public.offers o
  join public.bank_refs b on public.bank_norm(b.bank) = public.bank_norm(o.bank)
  where o.id = p_offer and o.status = 'ok'
    and b.user_id <> auth.uid() and (public.is_friend(b.user_id) or public.is_admin_user(b.user_id))
  on conflict (offer_id, user_id) do nothing;
  return query
  select l.id, l.user_id,
         case when public.ref_kind_of(l.id) = 'einzeln'
              then coalesce((select k.code from public.bank_ref_codes k where k.given_to = auth.uid() and k.given_offer = p_offer limit 1), '')
              else l.code end,
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id),
         (select count(*)::int from public.ref_uses u where u.ref_id = l.id and u.status = 'done'),
         public.is_admin_user(l.user_id), l.from_bank,
         public.ref_kind_of(l.id),
         public.ref_bank_free(l.user_id, o.bank, auth.uid()),
         x.claim_months, x.note
  from public.ref_links l
  join public.offers o on o.id = l.offer_id
  cross join lateral public.ref_rule(l.user_id, o.bank) x
  where l.offer_id = p_offer
    and (l.user_id = auth.uid() or public.is_friend(l.user_id) or public.is_admin_user(l.user_id))
    and (l.user_id = auth.uid() or not public.ref_paused(l.user_id, o.bank)
         or exists (select 1 from public.ref_uses u where u.ref_id = l.id and u.user_id = auth.uid()));
end $$;
revoke all on function public.ref_choices(uuid) from public, anon;
grant execute on function public.ref_choices(uuid) to authenticated;

-- Wie 0008, dazu: pausierte Banken sieht nur die Person selbst
create or replace function public.bank_refs_of(p_user uuid)
returns table (bank text, code text, kind text, free integer, used integer, max_n integer, period text,
               claim_months integer, note text, ext_used integer)
language sql stable security definer set search_path = '' as $$
  select r.bank, case when x.kind = 'einzeln' then '' else r.code end, x.kind,
         public.ref_bank_free(r.user_id, r.bank, null),
         public.ref_bank_used(r.user_id, r.bank, x.period, null),
         x.max_n, x.period, x.claim_months, x.note,
         case when r.user_id = auth.uid() then r.ext_used end
  from public.bank_refs r cross join lateral public.ref_rule(r.user_id, r.bank) x
  where r.user_id = p_user
    and (p_user = auth.uid() or public.is_friend(p_user) or public.is_admin_user(p_user))
    and (p_user = auth.uid() or not public.ref_paused(r.user_id, r.bank))
  order by r.bank
$$;
revoke all on function public.bank_refs_of(uuid) from public, anon;
grant execute on function public.bank_refs_of(uuid) to authenticated;

-- Auch direkt aus der Tabelle: pausierte Bank-Links sieht nur die Person selbst
drop policy if exists "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs;
create policy "Bank-Werbelinks: eigene, Freunde, Entwickler" on public.bank_refs
  for select to authenticated
  using (user_id = auth.uid()
         or ((public.is_friend(user_id) or public.is_admin_user(user_id)) and not public.ref_paused(user_id, bank)));

-- Kündigungsseite je Bank
alter table public.bank_info add column if not exists cancel_url text not null default '';
alter table public.bank_info drop constraint if exists bank_info_cancel_url_ok;
alter table public.bank_info add constraint bank_info_cancel_url_ok
  check (cancel_url = '' or (cancel_url ~* '^https://[^[:space:]"''<>]+$' and char_length(cancel_url) <= 500));
grant insert (cancel_url), update (cancel_url) on public.bank_info to authenticated;


-- ============================================================
-- supabase/daten/kuendigen_2026-12.sql
-- ============================================================
-- Kündigungsseiten der Banken (bank_info.cancel_url, Migration 0014) und Consorsbank-Link, abgerufen am 05.12.2026.
-- Erst ausführen, wenn 0014_werben_pause.sql gelaufen ist. Kann gefahrlos mehrfach laufen.
-- Nur offizielle Seiten der Bank, die erklären, wo man das Konto kündigt (oder das Formular dafür).
-- Ein Link direkt ins Online-Banking geht bei keiner Bank, dort muss man sich erst anmelden.
--
--   ING            Hilfe „Girokonto kündigen und Girokonto löschen“ (Online-Banking: Konto → mehr → Konto löschen)
--   comdirect      FAQ „Wie kann ich mein comdirect Konto kündigen?“ (Verwaltung → Meine Daten)
--   Commerzbank    Hilfe „Konto kündigen / löschen“ (Konten & Karten → Verwaltung → Kontoauflösung, oder Formular)
--   Postbank       Formular „Auflösung eines Postbank Girokontos“ (PDF); im Online-Banking geht es auch
--   Deutsche Bank  FAQ „Wie kündige ich mein Girokonto?“ (Services → Konto → Konto kündigen)
--   DKB            FAQ „Wie kündige ich meine Konten und Karten?“ (Kreditkarte: Web-Banking → Karten → Karte kündigen)
--   Consorsbank    FAQ „Wie lösche ich mein Konto oder Depot?“
--   UmweltBank     Service „Konto kündigen“ (Girokonto: unterschriebenes Formular per Post)
--   Volkswagen Bank FAQ Girokonto (Online-Banking: Girokonto → Kündigen, oder Formular)
--   BBVA           Ratgeber der Bank „Wie schließt man ein Girokonto?“ (schriftlich, z. B. per App-Nachricht)
-- Ohne eigene Seite (weggelassen): 1822direkt (nur im Online-Banking: Einstellungen → Kontenfunktionen →
-- Konto- und Depotschließung), Berliner Volksbank, BBBank, PSD Bank RheinNeckarSaar.

insert into public.bank_info (bank, cancel_url)
select v.bank, v.url from (values
  ('ING',             'https://www.ing.de/hilfe/produkte/girokonto/giroloeschen/'),
  ('comdirect',       'https://www.comdirect.de/faq/kuendigung'),
  ('Commerzbank',     'https://www.commerzbank.de/hilfe/kontoverwaltung/konto-kuendigen-loeschen/'),
  ('Postbank',        'https://www.postbank.de/dam/postbank/pdf/privatkunden/konten/Postbank-Aufloesung-eines-Girokontos-921-115-200-0923a.pdf'),
  ('Deutsche Bank',   'https://www.deutsche-bank.de/pk/service-und-kontakt/services/fragen-antworten/konto-und-debitkarten/wie-kuendige-ich-mein-girokonto.html'),
  ('DKB',             'https://www.dkb.de/fragen-antworten/wie-kuendige-ich-meine-konten-und-karten'),
  ('Consorsbank',     'https://www.consorsbank.de/web/Wissen/FAQ/kontokarten/Konto-Depot-loeschen'),
  ('UmweltBank',      'https://www.umweltbank.de/service/online-banking/konto-kuendigen/'),
  ('Volkswagen Bank', 'https://www.volkswagenbank.de/hilfe-service/fragen-antworten/girokonto.html'),
  ('BBVA',            'https://www.bbva.de/blog/finanzen-in-kuerze/girokonto-schliessen.html')
) as v(bank, url)
on conflict (public.bank_norm(bank)) do update set cancel_url = excluded.cancel_url;

-- Consorsbank: „Zur Bank“ führt auf die Seite für neue Kunden (Wunsch des Projektinhabers, 05.12.2026).
-- Die Bedingungen bleiben unter „Quelle“ verlinkt.
update public.offers set link = 'https://www.consorsbank.de/web/Service/Freunde-werben/Neukunde'
where bank = 'Consorsbank' and valid_until = '2027-01-31';


-- ============================================================
-- supabase/migrations/0015_push_neue_aktion.sql
-- ============================================================
-- Prämio · Push an das Prämio-Team, wenn jemand eine Aktion einreicht.
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Braucht 0005_push.sql (Warteschlange). Benachrichtigt alle Admins mit angemeldetem Gerät,
-- außer der Person, die eingereicht hat. Eine Nachricht je Aktion.

create or replace function public.push_on_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if new.status <> 'review' then return null; end if;
  for r in
    select p.id from public.profiles p
    where p.is_admin and p.id is distinct from new.created_by
  loop
    perform public.push_enqueue(r.id, 'offer-review:' || new.id,
      'Neue Aktion zum Prüfen',
      coalesce(public.push_first_name(new.created_by), 'Jemand') || ' hat ' || left(new.bank, 60)
        || case when new.amount > 0 then ' (' || new.amount || ' €)' else '' end || ' eingereicht.',
      '/?tab=acc&admin=1');
  end loop;
  return null;
end $$;
revoke all on function public.push_on_offer() from public, anon, authenticated;
drop trigger if exists push_offer on public.offers;
create trigger push_offer after insert on public.offers
  for each row execute function public.push_on_offer();

