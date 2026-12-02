#!/bin/bash
# Legt eine frische Test-Datenbank mit den echten Migrationen an.
# Aufruf: tests/e2e/setup-db.sh [name]   (braucht psql und PGPASSWORD bzw. lokalen Postgres)
set -e
DB=${1:-praemio_e2e}
export PGHOST=${PGHOST:-127.0.0.1} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
cd "$(dirname "$0")/../.."
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
for f in supabase/test/stub_auth.sql supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" 2>&1 | grep -v NOTICE || true
done
