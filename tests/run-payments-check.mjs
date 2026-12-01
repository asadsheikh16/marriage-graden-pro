// tests/run-payments-check.mjs — payment ledger ke SQL checks, PGlite (WASM PostgreSQL) par. Server ki zaroorat nahi, live DB nahi chhuta.
// Chalane ka tarika (package.json mein kuch add nahi hota):
//   npm i --no-save @electric-sql/pglite && node tests/run-payments-check.mjs
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const db = new PGlite();
await db.exec(`create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid $$;
create role anon nologin; create role authenticated nologin;
grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;`);
for (const f of ['schema.sql', 'migrations/002_public_venues.sql', 'migrations/003_hold_expiry.sql', 'migrations/004_expenses.sql', 'migrations/005_payment_ledger.sql', 'tests/payments-check.sql']) {
  await db.exec(read(f));
}
const { rows } = await db.query('select label, pass, detail from public.pay_log order by id');
let failed = 0;
for (const r of rows) { if (!r.pass) failed++; console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.label}${r.pass ? '' : '  -> ' + r.detail}`); }
console.log(`\n${rows.length} checks, ${failed} failed`);
process.exit(failed || rows.length === 0 ? 1 : 0);
