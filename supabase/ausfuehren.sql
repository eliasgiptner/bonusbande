-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei.
-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen.
-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern.

-- ============================================================
-- supabase/daten/werbe_arten_2026-12c.sql
-- ============================================================
-- Consorsbank wirbt mit Codes, die je geworbener Person nur einmal gelten → Werbe-Art „einzeln“
-- (vorher als „link“ eingetragen, weil der Code per E-Mail weitergeleitet wird; das las sich wie mehrfach nutzbar).
-- Belege: Hinweis des Projektinhabers als Consorsbank-Kunde (10.12.2026); erfahrungen.com: „individueller
--   Werbungscode (im Onlinebanking anforderbar)“. Die Bank-Seite blockt automatische Abrufe.
-- Limit bleibt wie gehabt (keine Obergrenze auf der Seite genannt). Kann gefahrlos mehrfach laufen.
update public.bank_info
set ref_kind = 'einzeln',
    ref_note = 'Für jede Person einen eigenen Werbungscode im Online-Banking anfordern. Ein Code gilt nur einmal.',
    checked_at = '2026-12-10', updated_at = now()
where public.bank_norm(bank) = public.bank_norm('Consorsbank');

