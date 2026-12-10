#!/bin/bash
# Prüft alle Zugriffsregeln gegen eine frische lokale Datenbank.
# Jede Zeile mit "FEHLER" ist ein Sicherheitsproblem. Aufruf: npm run test:db
set -e
export PGHOST=${PGHOST:-127.0.0.1} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
cd "$(dirname "$0")/../.."
fail=0
for t in rls_test community_test push_test bank_refs_test werbe_arten_test bedingungen_test kontofuehrung_test aktion_details_test werber_praemie_test werben_pause_test push_neue_aktion_test werber_nachfragen_test werben_vorausfuellen_test sperre_kreditkarte_test push_bedingungen_test absahner_test werbe_code_test profil_bilanz_test; do
  psql -q -d postgres -c "drop database if exists praemio_test" -c "create database praemio_test" 2>&1 | grep -v NOTICE || true
  for f in supabase/test/stub_auth.sql supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d praemio_test -f "$f" 2>&1 | grep -v NOTICE || true; done
  out=$(psql -q -d praemio_test -f supabase/test/$t.sql 2>&1 | grep -E '^ *(ok|FEHLER)' || true)
  echo "$out"
  echo "$out" | grep -q FEHLER && fail=1
  [ -n "$out" ] || fail=1
done
# Sammeldatei für den SQL Editor: aktuell, und läuft auf dem Stand vor den offenen Dateien
bash scripts/sql-sammeln.sh --pruefen || fail=1
psql -q -d postgres -c "drop database if exists praemio_bundle" -c "create database praemio_bundle" 2>&1 | grep -v NOTICE || true
for f in supabase/test/stub_auth.sql supabase/migrations/*.sql; do
  grep -qxF "$f" supabase/ausfuehren.txt || psql -q -v ON_ERROR_STOP=1 -d praemio_bundle -f "$f" 2>&1 | grep -v NOTICE || true
done
for f in supabase/daten/aktionen_2026-12.sql supabase/daten/aktionen_2026-12b.sql supabase/daten/aktionen_2026-12c.sql supabase/daten/aktionen_2026-12d.sql; do psql -q -v ON_ERROR_STOP=1 -d praemio_bundle -o /dev/null -f "$f" 2>&1 | grep -v NOTICE || true; done
out=$(node supabase/test/sammeldatei.mjs praemio_bundle 2>&1)
echo "$out"; echo "$out" | grep -q '^ok' || fail=1
[ $fail = 0 ] && echo "Alle Datenbank-Prüfungen bestanden." || { echo "Datenbank-Prüfungen fehlgeschlagen."; exit 1; }
