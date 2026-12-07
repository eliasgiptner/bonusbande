#!/usr/bin/env bash
# Baut supabase/ausfuehren.sql aus der Liste in supabase/ausfuehren.txt.
# Mit --pruefen: nur prüfen, ob die Datei aktuell ist (für die Tests).
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp)
files=$( (grep -v '^\s*#' supabase/ausfuehren.txt || true) | sed '/^\s*$/d')
{
  echo "-- Alles, was noch im Supabase SQL Editor laufen muss, in einer Datei."
  echo "-- Komplett einfügen und auf Run klicken. Kann gefahrlos mehrfach laufen."
  echo "-- Automatisch gebaut aus supabase/ausfuehren.txt (npm run sql), bitte nicht von Hand ändern."
  if [ -z "$files" ]; then echo; echo "-- Gerade gibt es nichts auszuführen."; fi
  for f in $files; do
    [ -f "$f" ] || { echo "Fehlt: $f" >&2; exit 1; }
    echo; echo "-- ============================================================"
    echo "-- $f"; echo "-- ============================================================"
    cat "$f"; echo
  done
} > "$out"
if [ "${1:-}" = "--pruefen" ]; then
  cmp -s "$out" supabase/ausfuehren.sql || { echo "supabase/ausfuehren.sql ist nicht aktuell: npm run sql" >&2; rm -f "$out"; exit 1; }
  rm -f "$out"; echo "supabase/ausfuehren.sql ist aktuell."
else
  mv "$out" supabase/ausfuehren.sql; echo "supabase/ausfuehren.sql gebaut ($(echo "$files" | grep -c . || true) Dateien)."
fi
