-- Fristen für die vorhandenen Aktionen, aus deren offiziellen Bedingungen (siehe aktionen_2026-12.sql und -12b.sql).
-- Erst ausführen, wenn 0006_fristen.sql gelaufen ist. Kann gefahrlos mehrfach laufen.
-- Leer (null) = steht nicht in den Bedingungen, die App schätzt dann.

update public.offers o set cond_months = f.cm, cond_until = f.cu::date, payout_months = f.pm, payout_date = f.pd::date, keep_months = f.km
from (values
  -- Bank,          Aktion bis,   Bed. Monate, Bed. bis,     Prämie Monate, Prämie am,    behalten Monate
  ('ING',           '2026-12-15', 4,    null,         null, null,         0),    -- 4 Monate; Einwilligung „bis zur Prämie“
  ('Deutsche Bank', '2026-12-31', null, null,         null, '2027-02-28', 12),   -- keine Bedingung; Gutschrift bis Ende Februar 2027; 12 Monate behalten
  ('Postbank',      '2026-12-30', null, null,         null, '2027-02-28', 12),   -- Auszahlung spätestens Februar 2027; 12 Monate behalten
  ('comdirect',     '2027-02-14', 3,    null,         4,    null,         12),   -- ersten 3 Monate; Prämie im 4. Monat; 12 Monate behalten
  ('1822direkt',    '2026-12-07', null, '2027-03-31', null, '2027-04-23', null), -- bis 31.03.2027; Auszahlung 12.–23.04.2027
  ('Consorsbank',   '2027-01-31', 4,    null,         null, null,         0),    -- ersten 4 Monate; Einwilligung bis zur Gutschrift
  ('DKB',           '2026-12-14', null, '2027-01-15', null, '2027-01-31', 12)    -- bis 15.01.2027; Gutschrift 31.01.2027; 365 Tage behalten
) as f(bank, until, cm, cu, pm, pd, km)
where o.bank = f.bank and o.valid_until = f.until::date;

-- Commerzbank läuft ohne Enddatum: 3 Monate aktiv nutzen, mindestens 3 Monate bestehen lassen
update public.offers set cond_months = 3, keep_months = 3 where bank = 'Commerzbank' and valid_until is null;

-- Kontrolle
select bank, valid_until, cond_months, cond_until, payout_months, payout_date, keep_months
from public.offers where status = 'ok' order by valid_until nulls last, bank;
