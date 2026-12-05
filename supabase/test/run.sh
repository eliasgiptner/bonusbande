#!/bin/bash
# Prüft alle Zugriffsregeln gegen eine frische lokale Datenbank.
# Jede Zeile mit "FEHLER" ist ein Sicherheitsproblem. Aufruf: npm run test:db
set -e
export PGHOST=${PGHOST:-127.0.0.1} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
cd "$(dirname "$0")/../.."
fail=0
for t in rls_test community_test push_test bank_refs_test werbe_arten_test bedingungen_test kontofuehrung_test; do
  psql -q -d postgres -c "drop database if exists praemio_test" -c "create database praemio_test" 2>&1 | grep -v NOTICE || true
  for f in supabase/test/stub_auth.sql supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d praemio_test -f "$f" 2>&1 | grep -v NOTICE || true; done
  out=$(psql -q -d praemio_test -f supabase/test/$t.sql 2>&1 | grep -E '^ *(ok|FEHLER)' || true)
  echo "$out"
  echo "$out" | grep -q FEHLER && fail=1
  [ -n "$out" ] || fail=1
done
[ $fail = 0 ] && echo "Alle Datenbank-Prüfungen bestanden." || { echo "Datenbank-Prüfungen fehlgeschlagen."; exit 1; }
