-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0021_werbe_code.sql
-- ============================================================
-- Prämio · Werben: Link oder Code?
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Braucht 0008 (bank_info).
--
-- bank_info.ref_code sagt, ob die Bank mit einem Code statt einem Link wirbt (vom Prämio-Team, aus den Bedingungen):
--   true  Code (bei „link“: ein Code für alle, bei „einzeln“: eigener Code je Person)
--   false Link
--   null  steht nicht fest, der Werber wählt selbst
-- Damit füllt die Werben-Seite „Code für alle“ bzw. „Eigener Code je Person“ vor.

alter table public.bank_info add column if not exists ref_code boolean;
grant insert (ref_code), update (ref_code) on public.bank_info to authenticated;


-- ============================================================
-- supabase/daten/werbe_arten_2026-12d.sql
-- ============================================================
-- Werbe-Arten nachgeprüft (10.12.2026): Link oder Code (ref_code, Migration 0021), und raus, was nicht sicher belegt ist.
-- Braucht 0021_werbe_code.sql. Kann gefahrlos mehrfach laufen.
--
-- Bestätigt (Seite der Bank heute abgerufen bzw. offizielle Bedingungen):
--   ING          Link für alle: „Senden Sie Ihren persönlichen "Kunden werben Kunden"-Link an Freunde oder die Familie.“ (ing.de/hilfe/produkte/kwk)
--   UmweltBank   Link für alle: „Ihren persönlichen Empfehlungslink erstellen und mit Ihren Freund:innen, Bekannten oder Ihrer Familie teilen“
--   BBBank       Link für alle: „Persönlichen Empfehlungslink erstellen … Link an Freunde oder Familie weitergeben“
--   Trade Republic  Code für alle: Kundenbedingungen Promotionen (07.03.2026): „persönlichen Empfehlungscode“, Ziffer 2.2.5 höchstens 40 Neukunden
--   Consorsbank  eigener Code je Person (Projektinhaber als Kunde, 10.12.2026)
--   Postbank, Deutsche Bank  nachträglich melden (offizielle Bedingungen, unverändert)
--   Revolut      Link für alle: „persönlicher Empfehlungslink“ (Bedingungen am 07.12.2026; heute blockt die Seite automatische Abrufe)
-- Nicht sicher, daher Werbe-Art entfernt (Werber wählt selbst):
--   DKB          Für jeden Link wählt man, wer die Prämie bekommt. Ob ein Link für mehrere Personen gilt, steht nicht da.
--   Berliner Volksbank  Empfehlung über Tellja, der Link läuft 30 Tage nach dem Versand ab. Ob je Person oder für alle, ist offen.
--                Auch das Limit „unbegrenzt“ raus: Die Seite sagt nur, dass man beliebig viele Empfehlungen versenden kann.
--   Commerzbank  Link oder Code, für alle oder je Person: Bedingungen heute nicht abrufbar (404). Limit 3 je Quartal bleibt (Stand 12.11.2026).
--   comdirect    „Generierung des Empfehlungslinks“, ob je Person oder für alle, steht nicht da; Seite heute nicht abrufbar.

update public.bank_info i set ref_code = v.code, checked_at = '2026-12-10', updated_at = now()
from (values ('ING', false), ('UmweltBank', false), ('BBBank', false), ('Revolut', false), ('Trade Republic', true), ('Consorsbank', true)) as v(bank, code)
where public.bank_norm(i.bank) = public.bank_norm(v.bank);

update public.bank_info i set ref_kind = null, ref_code = null, checked_at = '2026-12-10', updated_at = now()
where public.bank_norm(i.bank) in (public.bank_norm('DKB'), public.bank_norm('Berliner Volksbank'), public.bank_norm('Commerzbank'), public.bank_norm('comdirect'));

update public.bank_info set ref_max = null where public.bank_norm(bank) = public.bank_norm('Berliner Volksbank');

update public.bank_info set ref_note = 'Für jede Person einen eigenen Werbungscode im Online-Banking anfordern. Ein Code gilt nur einmal.'
where public.bank_norm(bank) = public.bank_norm('Consorsbank');

-- Limits nachgeprüft (10.12.2026): ING 10/Jahr, Postbank 10/Kalenderjahr, Deutsche Bank 10/Jahr, UmweltBank 5/Monat,
-- Trade Republic 40 insgesamt stehen so in den Bedingungen. Consorsbank (consorsbank.de/web/Service/Freunde-werben)
-- und BBBank nennen keine Obergrenze. Das heißt nicht „unbegrenzt“, daher leer statt 0.
-- (Die „6 pro Jahr“ bei der Consorsbank stammen von älteren Fremdseiten, nicht von der Bank.)
update public.bank_info set ref_max = null
where public.bank_norm(bank) in (public.bank_norm('Consorsbank'), public.bank_norm('BBBank'));


-- ============================================================
-- supabase/migrations/0022_profil_bilanz.sql
-- ============================================================
-- Profil-Übersicht: Was hat eine Person insgesamt mit Prämio gemacht?
-- amount: Summe der Prämien aller Pool-Aktionen, die sie als „Prämie da“
--         abgehakt hat (Tabelle completions), seit Beginn.
-- done:   Anzahl dieser Aktionen.
-- recruited: Wie viele verschiedene Leute haben über ihren Werbelink ein
--         Konto eröffnet (oder die Aktion geschafft)?
-- Sichtbar nur für die Person selbst und ihre Freunde, sonst keine Zeile.
-- Kann mehrfach laufen.

create or replace function public.person_stats(p_user uuid)
returns table (amount integer, done integer, recruited integer)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select sum(o.amount)::int from public.completions c join public.offers o on o.id = c.offer_id
              where c.user_id = p_user), 0),
    (select count(*)::int from public.completions c where c.user_id = p_user),
    (select count(distinct u.user_id)::int from public.ref_uses u join public.ref_links l on l.id = u.ref_id
      where l.user_id = p_user and u.user_id <> p_user and (u.status = 'done' or u.opened_at is not null))
  where auth.uid() is not null and p_user is not null
    and (p_user = auth.uid() or public.is_friend(p_user))
$$;

revoke all on function public.person_stats(uuid) from public, anon;
grant execute on function public.person_stats(uuid) to authenticated;

