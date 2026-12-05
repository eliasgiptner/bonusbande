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

