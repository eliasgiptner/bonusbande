-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/migrations/0018_sperre_kreditkarte.sql
-- ============================================================
-- Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (z. B. DKB Visa Kreditkarte):
-- lock_scope bekommt den Wert 'karte'. Sonst unverändert wie in 0011. Kann gefahrlos mehrfach laufen.
alter table public.offers drop constraint if exists offers_details_ok;
alter table public.offers add constraint offers_details_ok check (
  (lock_scope is null or lock_scope in ('konto', 'alle', 'karte'))
  and (lock_banks is null or char_length(lock_banks) <= 200)
  and (product is null or char_length(product) <= 120)
  and (payout_kind is null or payout_kind in ('geld', 'gutschein', 'punkte', 'zins', 'sache'))
  and (payout_note is null or char_length(payout_note) <= 100)
  and (promo_code is null or (char_length(promo_code) between 1 and 60 and promo_code !~ '[[:space:]]'))
  and (open_via is null or open_via in ('online', 'filiale'))
  and (ident is null or ident in ('video', 'post', 'eid'))
  and (source is null or (char_length(source) <= 500 and source ~* '^https://[^[:space:]"''<>]+$'))
);


-- ============================================================
-- supabase/daten/details_2026-12b.sql
-- ============================================================
-- DKB Visa Kreditkarte: Neukunden-Regel „nur eine frühere Kreditkarte zählt“ (braucht 0018_sperre_kreditkarte.sql).
-- Quelle: dkb.de/privatkunden/karten/visa-kreditkarte, Aktionsbedingungen (abgerufen 07.12.2026):
--   „Teilnahmeberechtigt sind ausschließlich volljährige natürliche Personen, die keine Visa Kreditkarte bei der DKB
--   haben oder in den letzten 12 Monaten hatten (unabhängig davon, ob die Karte noch aktiv ist oder bereits gekündigt
--   wurde).“ Ein DKB-Girokonto allein schließt also nicht aus. Kann gefahrlos mehrfach laufen.
update public.offers set lock_scope = 'karte', lock_months = 12
where bank = 'DKB' and valid_until = '2026-12-14';


-- ============================================================
-- supabase/migrations/0019_push_bedingungen.sql
-- ============================================================
-- Prämio · Push-Erinnerungen für einzelne Bedingungen (z. B. „Geldeingang ab 1.500 € (2 von 3)“).
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Braucht 0005 (Push) und 0016 (push_due_reminders).
--
-- Die App rechnet die Termine selbst aus (dieselben wie im Kalender) und legt sie beim Abgleich in
-- user_state.data.pushRem ab: [{d: Datum, b: Bank, t: Text, id: Schlüssel}]. Der Server schickt am Tag d
-- eine Benachrichtigung. Alte App-Stände ohne pushRem: es passiert nichts.
-- push_due_reminders unten ist die Fassung aus 0016, ergänzt um den Aufruf von push_part_reminders.

create or replace function public.push_part_reminders(p_today date default (now() at time zone 'Europe/Berlin')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  d date;
begin
  for r in
    select s.user_id, e.value as e
    from public.user_state s
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data -> 'pushRem') = 'array' then s.data -> 'pushRem' else '[]'::jsonb end) e
    where exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
  loop
    begin
      d := (r.e ->> 'd')::date;
    exception when others then d := null;  -- kaputtes Datum: überspringen
    end;
    continue when d is distinct from p_today or coalesce(r.e ->> 't', '') = '';
    perform public.push_enqueue(r.user_id,
      'part:' || left(coalesce(r.e ->> 'id', ''), 60) || ':' || p_today,
      coalesce(nullif(left(r.e ->> 'b', 60), ''), 'Deine Aktion'),
      'Denk dran: ' || left(r.e ->> 't', 120), '/?tab=cal');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.push_part_reminders(date) from public, anon, authenticated;

create or replace function public.push_due_reminders(p_today date default (now() at time zone 'Europe/Berlin')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
  d date;
  t text;
  b text;
  k text;
  asked jsonb;
  nein integer;
  last date;
  nx date;
  gap integer;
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

  -- Werber-Prämie: Ist sie da? Fragen am Tag nach ref_ok_at + ref_days, dann alle drei Tage,
  -- insgesamt höchstens dreimal. Die Antworten der App stehen im gesicherten Stand des Werbers:
  --   data.wp[]          eingetragene Werber-Prämien (id 'r-<geworben>-<aktion>'): dann nicht mehr fragen
  --   data.wpAsk[id]     {n: so oft „noch nicht da“ gesagt, last: zuletzt am}
  -- Nach einem „noch nicht“ geht es drei Tage danach weiter. Benachrichtigungen ohne Antwort zählen mit.
  for r in
    select l.user_id as werber, u.user_id as geworben, o.bank, o.id as offer_id,
           u.ref_ok_at + o.ref_days + 1 as due, s.data
    from public.ref_uses u
    join public.ref_links l on l.id = u.ref_id
    join public.offers o on o.id = u.offer_id
    left join public.user_state s on s.user_id = l.user_id
    where u.ref_ok_at is not null and o.ref_days is not null
      and u.ref_ok_at + o.ref_days + 1 <= p_today
      and (public.are_friends(u.user_id, l.user_id) or public.ref_kind_of(l.id) = 'nachtraeglich')
      and exists (select 1 from public.push_subscriptions p where p.user_id = l.user_id)
  loop
    k := 'r-' || r.geworben || '-' || r.offer_id;
    continue when exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(r.data -> 'wp') = 'array' then r.data -> 'wp' else '[]'::jsonb end) w
      where w ->> 'id' = k);
    begin
      asked := r.data -> 'wpAsk' -> k;
      nein := coalesce(least(greatest((asked ->> 'n')::integer, 0), 3), 0);
      last := (asked ->> 'last')::date;
    exception when others then nein := 0; last := null;  -- kaputter Eintrag: wie nie gefragt
    end;
    continue when nein >= 3;
    nx := case when nein = 0 or last is null then r.due else greatest(r.due, last + 3) end;
    gap := p_today - nx;
    if gap >= 0 and gap % 3 = 0 and nein + gap / 3 < 3 then
      perform public.push_enqueue(r.werber,
        'werber:' || r.geworben || ':' || r.offer_id || ':' || p_today,
        left(r.bank, 60), 'Ist deine Werber-Prämie für ' || public.push_first_name(r.geworben) || ' da? Tipp hier und sag es Prämio.', '/?tab=acc');
      n := n + 1;
    end if;
  end loop;
  n := n + public.push_part_reminders(p_today);
  return n;
end $$;
revoke all on function public.push_due_reminders(date) from public, anon, authenticated;

