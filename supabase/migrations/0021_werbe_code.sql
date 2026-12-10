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
