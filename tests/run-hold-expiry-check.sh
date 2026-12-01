#!/usr/bin/env bash
# tests/run-hold-expiry-check.sh
# schema.sql + migrations/002 + migrations/003 local PostgreSQL 15 par chalakar
# hold ki aakhri date (hold_until) ke rules check karta hai. Supabase par nahi chalta.
#
# Use karne ka tarika:
#   PSQL="sudo -u postgres psql" ./tests/run-hold-expiry-check.sh
#   (default PSQL: psql -U postgres)
set -euo pipefail

DB="${TEST_DB:-mgp_hold_expiry_test}"
PSQL="${PSQL:-psql -U postgres}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "== Test database banate hain: $DB"
$PSQL -d postgres -q -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"

echo "== schema.sql + migrations/002 + 003 + tests/hold-expiry-check.sql chalate hain"
(cd "$ROOT" && $PSQL -d "$DB" -q -f tests/hold-expiry-check.sql > /tmp/mgp-hold-check.out 2>&1) || true

FAILED=$($PSQL -d "$DB" -tA -c "select count(*) filter (where not pass) from hold_log")
TOTAL=$($PSQL -d "$DB" -tA -c "select count(*) from hold_log")
echo "== Hold expiry checks: $TOTAL, failed: $FAILED"
if [ "$FAILED" != "0" ] || [ "$TOTAL" = "0" ]; then
  $PSQL -d "$DB" -c "select label, detail from hold_log where not pass"
  exit 1
fi
echo "== SAB PASS"
