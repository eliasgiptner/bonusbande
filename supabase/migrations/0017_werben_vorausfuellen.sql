-- Prämio · Werben: Angaben der Bank füllen nur noch vor, die eigene Angabe geht vor.
-- Ausführen: Supabase → SQL Editor (über supabase/ausfuehren.sql). Kann gefahrlos mehrfach laufen.
-- Braucht 0008 (bank_info, bank_refs, ref_rule).
--
-- Bisher galt bank_info (vom Prämio-Team aus den Bedingungen der Bank) fest, eigene Angaben wurden ignoriert.
-- Jetzt füllt bank_info die Werben-Seite vor; wer etwas anderes einträgt, für den gilt das.
--   own_kind  null = Art der Bank übernehmen
--   own_max   null = Limit der Bank übernehmen (ohne Angabe der Bank: unbegrenzt), 0 = unbegrenzt

create or replace function public.ref_rule(p_user uuid, p_bank text,
  out kind text, out max_n integer, out period text, out claim_months integer, out note text)
language sql stable security definer set search_path = '' as $$
  select coalesce(r.own_kind, i.ref_kind, 'link'),
         case when r.own_max is not null then r.own_max else i.ref_max end,
         case when r.own_max is null and i.ref_max is not null then i.ref_period else coalesce(r.own_period, 'jahr') end,
         i.claim_months, coalesce(i.ref_note, '')
  from (select 1) d
  left join public.bank_info i on public.bank_norm(i.bank) = public.bank_norm(p_bank)
  left join public.bank_refs r on r.user_id = p_user and public.bank_norm(r.bank) = public.bank_norm(p_bank)
$$;
revoke all on function public.ref_rule(uuid, text) from public, anon, authenticated;

create or replace function public.bank_refs_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if btrim(new.code) = '' and coalesce(new.own_kind, (select i.ref_kind from public.bank_info i
      where public.bank_norm(i.bank) = public.bank_norm(new.bank)), 'link') = 'link' then
    raise exception 'Bitte einen Link oder Code eingeben';
  end if;
  if tg_op = 'INSERT' or new.ext_used is distinct from old.ext_used then new.ext_at := current_date; end if;
  return new;
end $$;
