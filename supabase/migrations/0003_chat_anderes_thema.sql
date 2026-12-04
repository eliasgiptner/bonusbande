-- Hilfe-Chat „Zu einem anderen Thema fragen“: Nachrichten ohne Aktion (offer_id ist dann leer).
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
alter table public.messages alter column offer_id drop not null;
drop policy if exists "Chat: schreiben" on public.messages;
create policy "Chat: schreiben" on public.messages
  for insert to authenticated with check (user_id = auth.uid()
    and (offer_id is null or exists (select 1 from public.offers o where o.id = offer_id and o.status = 'ok')));
create index if not exists messages_other on public.messages (created_at) where offer_id is null;
