# Databases: SQLite and PostgreSQL

SOTTO runs on **SQLite** (a local file, the default) and on **PostgreSQL** (Neon, Supabase, Amazon RDS,
Prisma Postgres, or a server of your own). `DATABASE_URL` alone chooses: nothing else changes in the code.
Both providers run the full unit, integration and end-to-end suites.

| `DATABASE_URL` starts with | Provider | Prisma schema | Migrations | Driver adapter |
| --- | --- | --- | --- | --- |
| `file:` | SQLite file | `prisma/schema.prisma` | `prisma/migrations` | `@prisma/adapter-libsql` |
| `libsql:` (with `DATABASE_AUTH_TOKEN`) | hosted libSQL (Turso), **untested** | `prisma/schema.prisma` | `prisma/migrations` | `@prisma/adapter-libsql` |
| `postgres://` or `postgresql://` | PostgreSQL | `prisma/postgres/schema.prisma` (generated) | `prisma/postgres/migrations` | `@prisma/adapter-pg` |

Where the choice is made:

- `src/lib/database-url.ts` reads the provider from the URL scheme. Any other scheme is refused, and the
  error names the scheme only, never the URL (it can hold a password).
- `prisma7.config.ts` points Prisma at the schema and migrations of that provider, so `prisma generate`,
  `migrate` and `db seed` follow the URL. With no `DATABASE_URL` at all (a fresh clone's `postinstall`) it
  is SQLite.
- `src/lib/db-adapter.ts` builds the driver adapter for the app (`src/lib/db.ts`) and the seed.
- `src/server/db/dialect.ts` holds the few queries that differ between the two (see "What differs").

**The generated Prisma client is per provider.** After pointing `DATABASE_URL` at the other provider, run
`npm run db:generate`. With a mismatch the app stops as soon as it creates the client ("The Driver Adapter
`@prisma/adapter-pg`, based on `postgres`, is not compatible with the provider `sqlite` …"), and the test
setup stops with a message saying which client is generated.

## SQLite (the default)

```bash
cp .env.example .env          # DATABASE_URL="file:./prisma/dev.db"
npm install                   # also generates the client
npm run db:setup              # applies prisma/migrations and seeds the demo
npm run dev
```

## PostgreSQL

Tested with PostgreSQL 18.7. Any database the store's user can create tables in will do; give the store a
database of its own.

1. Put the connection string in `.env`:

   ```bash
   DATABASE_URL="postgresql://sotto:<password>@db.example.com:5432/sotto?sslmode=require"
   # Hosted databases that hand out a pooled URL for the app and a direct one for migrations
   # (Neon, Supabase): the pooled one above, the direct one here. Migrate uses it when set.
   DIRECT_DATABASE_URL="postgresql://sotto:<password>@db-direct.example.com:5432/sotto?sslmode=require"
   ```

   `?schema=name` selects a schema other than `public`, as Prisma's own URLs do. Prisma Postgres: use its
   direct TCP connection string (`postgres://…@db.prisma.io:5432/…`); the `prisma+postgres://` URL is not
   accepted.

2. Generate the client, create the tables and seed the demo:

   ```bash
   npm run db:generate   # the PostgreSQL client
   npm run db:setup      # prisma migrate deploy, then the seed
   ```

   The seed deletes every row first, so it refuses a database that is not on `localhost` (and any database
   when `NODE_ENV=production`) unless `SEED_FORCE=1` is set. On such a database where staff have used the
   admin, it also needs `SEED_WIPE_STAFF=1`, and on one that is not local it refuses the public demo
   passwords (see "Staff access"). A production store runs
   `npm run db:deploy` only, and never the seed: `npm run db:seed:staff` adds staff test accounts to a
   database that is kept.

3. Build and start as usual (`npm run build`, `npm run start`). The build reads the catalog, so the
   database must be reachable from the build machine.

The app keeps one connection pool per server process (node-postgres, 10 connections). On serverless
hosting, give it the provider's pooled URL and keep `DIRECT_DATABASE_URL` for migrations. Running behind a
transaction-mode pooler (PgBouncer, Supavisor) has not been tested.

### A local PostgreSQL server

Any of these gives a server on `localhost` (the seed runs there without `SEED_FORCE`):

- Docker: `docker run --name sotto-pg -e POSTGRES_PASSWORD=<password> -p 5432:5432 -d postgres:18`
- The `embedded-postgres` npm package, which downloads real PostgreSQL binaries (Windows, macOS, Linux).
  Install it in a folder **outside** this project, so its dependencies stay out of the store's.

## Tests on each provider

The unit and integration suites (`npm test`) run on SQLite unless `TEST_DATABASE_URL` names a PostgreSQL
database. Give the tests a database of their own: the setup seeds it, which empties it first. The setup
sets `SEED_WIPE_STAFF=1` for that seed, because the suites create staff there and the database serves
them alone; a test database that is not on `localhost` still needs `SEED_FORCE=1`, and `SEED_*` passwords
of its own: the seed refuses the public demo passwords of `.env.example` there.

```bash
# SQLite: integration tests run on prisma/test.db, a copy of the seeded prisma/dev.db.
npm run db:setup
npm test

# PostgreSQL (bash). The client must be the PostgreSQL one.
DATABASE_URL="postgresql://sotto:<password>@localhost:5432/sotto" npm run db:generate
TEST_DATABASE_URL="postgresql://sotto:<password>@localhost:5432/sotto_test" npm test
npm run db:generate   # back to the client of .env's DATABASE_URL
```

```powershell
# PostgreSQL (PowerShell)
$env:DATABASE_URL = "postgresql://sotto:<password>@localhost:5432/sotto"; npm run db:generate
Remove-Item Env:DATABASE_URL
$env:TEST_DATABASE_URL = "postgresql://sotto:<password>@localhost:5432/sotto_test"; npm test
Remove-Item Env:TEST_DATABASE_URL; npm run db:generate
```

On PostgreSQL the setup (`tests/setup/global-setup.ts`) creates the database if needed, applies
`prisma/postgres/migrations`, fails the run when they do not build exactly `prisma/postgres/schema.prisma`,
and seeds it. `tests/integration/database-concurrency.test.ts` sends the same requests at the same moment
(checkouts, coupon uses, cancellations, reviews, moderation, address books, cart and wishlist merges): it
passes on SQLite trivially and is the one that matters on PostgreSQL. `tests/integration/admin-pictures.test.ts`
does the same with two saves of one product's pictures, and `tests/integration/access-concurrency.test.ts`
with access changes: two Owners demoting each other, two saves of one role, and a role deleted while it is
being given. `tests/integration/access-migration.test.ts` applies the staff access migration to a database
built by the earlier migrations, on the provider of the run: its other half, and the checks that the audit
trail refuses `TRUNCATE`, are the 10 tests a SQLite run skips.

End-to-end tests run against a production build on a fresh database, whichever the provider: sign-in is
rate limited (8 attempts per email per 15 minutes) and the counts live in the database. The tests by role
sign in with one account per staff preset, so seed that database with `SEED_STAFF_PASSWORD` set (README,
"Testing").

```bash
npm run db:generate && npm run db:setup && npm run build
npm run start -- -p 3600
E2E_BASE_URL=http://localhost:3600 npx playwright test
```

## Adding a migration

`prisma/schema.prisma` is the one source of the models. Write only what both providers support: no
native types (`@db.…`) and no provider-only features. Then, for a change named `add_gift_cards`:

1. **SQLite.** With the SQLite `DATABASE_URL`: `npm run db:migrate -- --name add_gift_cards`. Prisma writes
   `prisma/migrations/<timestamp>_add_gift_cards/` and applies it to `prisma/dev.db`.
2. **The PostgreSQL schema.** `npm run db:schema:postgres` renders `prisma/postgres/schema.prisma` again.
3. **PostgreSQL.** Write the twin migration under the **same folder name** as the SQLite one, either way:
   - With a PostgreSQL database for development in `DATABASE_URL`:
     `npx prisma migrate dev --create-only --name add_gift_cards`, then rename the new folder in
     `prisma/postgres/migrations/` to the SQLite folder's name and apply it with `npm run db:deploy`.
   - Without a server, from the schema before and after the change:

     ```bash
     git show HEAD:prisma/postgres/schema.prisma > /tmp/before.prisma
     mkdir prisma/postgres/migrations/<timestamp>_add_gift_cards
     DATABASE_URL="postgresql://offline@localhost/offline" npx prisma migrate diff \
       --from-schema /tmp/before.prisma --to-schema prisma/postgres/schema.prisma --script \
       -o prisma/postgres/migrations/<timestamp>_add_gift_cards/migration.sql
     ```

     (The URL only selects the PostgreSQL schema in `prisma7.config.ts`; nothing connects to it.)
4. Read both SQL files, then commit both folders and `prisma/postgres/schema.prisma`.

Guards: `tests/unit/postgres-schema.test.ts` fails when `prisma/postgres/schema.prisma` is stale or a
migration has no twin of the same name, and the PostgreSQL test run fails when the PostgreSQL migrations
do not build the schema. `npm run db:schema:postgres -- --check` is the drift check alone, for CI.

### Data migrations

A migration that writes rows as well as tables, as `20261211215215_staff_access` does (the preset roles,
the Owners, the first audit rows), is created with `npm run db:migrate -- --create-only --name <name>`, so
nothing is applied before it is complete. The SQL Prisma cannot write goes below the generated DDL of each
twin, and `npm run db:migrate` then applies it:

- **Generate the rows from code.** Values that code defines are printed by a script, never typed:
  `npx tsx scripts/db/access-migration-sql.ts sqlite` (or `postgresql`) printed the data section of
  `staff_access` from `PRESET_ROLES` in `src/domain/access/presets.ts`.
- **SQLite dates.** The libSQL adapter stores a `DateTime` as ISO-8601 text with `+00:00`
  (`2026-12-12T09:00:00.000+00:00`). Write `strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')`. Never
  `CURRENT_TIMESTAMP`: it writes `2026-12-12 09:00:00`, with no zone and no milliseconds, and the text
  comparisons of date filters go wrong.
- **PostgreSQL dates.** Write `timezone('UTC', now())`: `now()` alone is converted to the session's
  `TimeZone`. Cast JSON text with `::jsonb`.
- **Columns in place.** For a new required column Prisma rebuilds the SQLite table, and dropping the old
  `User` table could cascade to its sessions, addresses, carts and wishlists. `staff_access` replaces that
  part with plain `ALTER TABLE … ADD COLUMN`s.
- **Triggers.** Prisma does not see functions or triggers, so the drift check stays clean. A SQLite table
  rebuild drops the table's triggers: a later migration that redefines `AccessEvent` must create them
  again, and `tests/integration/access-audit-trail.test.ts` fails when they are missing.
- **Applied migrations are frozen.** Prisma checksums them, so a later change to the presets ships as a new
  data migration.

`tests/unit/access-migration-sql.test.ts` holds both twins of `staff_access` to the script's output (the
preset rows, no table rebuild, no enum change, the date functions, the triggers).
`tests/integration/access-migration.test.ts` builds a database from the earlier migrations, writes rows the
way 0.3.2 wrote them, applies `staff_access` and reads everything back through Prisma.

## What differs, and how the code deals with it

| Topic | SQLite | PostgreSQL | In the code |
| --- | --- | --- | --- |
| Letter case in `contains` | `LIKE` ignores ASCII case | `LIKE` is case-sensitive | Admin searches use `textContains()` (ILIKE on PostgreSQL). Columns stored in one case (emails, order numbers, coupon codes, `Product.searchText`) are searched with text in that case. |
| Letters outside ASCII | case-sensitive | case-insensitive with ILIKE | Store search uses the lower-cased `searchText`, which is the same on both. |
| Json filters | path as `"$.key"` | path as `["key"]`, `mode` allowed | `jsonTextContains()` builds the right one. |
| DateTime | ISO-8601 text, UTC | `timestamp(3)`, UTC | Per-day sums use `utcDayOf()`. |
| Raw SQL | | | Kept to what both share: quoted identifiers, `CASE`, `COALESCE`, `LIKE … ESCAPE`, `LIMIT … OFFSET`. Counts and sums come back as `bigint` on PostgreSQL and go through `Number()`. |
| Sorting text | byte order (`BINARY`) | the database's collation (`en_US`: case and punctuation sort differently) | Lists sorted by name may order mixed-case or punctuated names differently. Nothing relies on byte order; ties are broken by id. |
| NULLs in `ORDER BY` | first when ascending | last when ascending | Sorts on a nullable column say where NULLs go (the customer list's last-order sort). |
| `Json` columns | text | `jsonb`: object keys are reordered, arrays keep their order | Nothing relies on key order. |
| `Bytes` columns (rendered pictures) | `BLOB` | `bytea` | Both clients return a `Uint8Array`. |
| Concurrency | one writer; the libSQL adapter runs one transaction at a time per process | transactions run side by side (READ COMMITTED) | See below. |

### Concurrency

On SQLite every transaction effectively runs alone. PostgreSQL runs them side by side, so every
read-then-write in `src/server` was checked to hold on its own. The patterns, in order of preference:

1. **Compare-and-set in the write itself.** `updateMany({ where: { id, <the value read> } })` and a check of
   the row count. PostgreSQL re-checks the condition against the committed row when the update had to wait,
   so the second writer sees count 0. Stock decrements (checkout), coupon usage limits, order status
   changes, payment status records (a late payment's refund never moves a payment back from REFUNDED),
   review moderation, reset-link claims, product-sheet stock edits, rate-limit buckets (and their
   sweep), cart adds (a line is written only while it holds the quantity the add planned from, else the
   add plans again), deleting a coupon only while no order used it (its usage count is part of the
   condition), and saving a staff role (its `version` is part of the condition). Foreign keys keep a
   product from landing in a category deleted at the same moment.
2. **Unique constraints, with a retry or a friendly refusal.** Order numbers (retried with a new number),
   one cart and one wishlist per account, one review per customer and product, slugs, SKUs, coupon codes,
   newsletter addresses (a native `INSERT … ON CONFLICT` upsert), wishlist merges sent twice (retried).
3. **Row locks before a read-then-write that a condition cannot express.** `lockRowsForUpdate()`
   (`SELECT … FOR NO KEY UPDATE` on PostgreSQL, nothing on SQLite) takes the product before a review
   changes and its rating is recounted, and before a rendered picture set replaces its pictures (the
   product, its fingerprint and the set's files are read after the lock: the save or sheet edit before
   may have changed them); the coupon before an email's earlier uses are counted against a
   per-customer limit; the account before its address book's defaults move; and every category before
   a save files one under a parent (two crossing moves would each pass the tree check and close a
   loop). The lock does not hold up inserts that only point at the row, such as an order's items.

   Access writes share one lock: `withAccessChange` (`src/server/admin/access/lock.ts`) takes the Owner
   role's row first, so every change to an account's role, status, password or sessions, and to a role,
   runs one at a time. Inside it the actor is read again (one demoted a moment ago is judged by the new
   role), and every check that counts or compares reads the last commit: at least one active Owner
   remains, a role is deleted only with no members, and a role change is refused when the account's role
   is no longer the one the dialog showed. `npm run db:seed:staff` and `npm run db:grant-owner` take the
   same lock. On SQLite, which runs one write transaction at a time anyway, it takes nothing.
4. **One lock order.** Transactions that write several rows take inventory by variant id, then products
   by id, then the coupon (checkout, order cancellation, a product sheet's stock edits), so they queue
   instead of deadlocking. A deadlock or serialization failure that still happens is error `P2034` on
   both providers, and checkout retries it. Checkout reads the picture each order item keeps once it
   holds the products, so a pictures save (which locks the product first) cannot delete that file
   before the order shows it.

Serializable isolation would also have done, at the price of retrying every transaction on conflict;
the four patterns above keep the default isolation level and make the rare waits explicit.

## Staff access

Since 0.4.0 the admin is open to staff by role. Three tables hold it: `StaffRole` (a named set of
permission keys), `StaffMember` (one role per account; no row means a customer) and `AccessEvent` (the
audit trail). `User` gains `disabledAt` and `passwordChangeRequired`. The 42 keys and the seven preset
roles (Owner, Admin, Manager, Catalog editor, Warehouse, Support, Viewer) are code, in
`src/domain/access/`; roles are data. `User.role` stays only as a mirror: it is `ADMIN` for an active
Owner and `CUSTOMER` for everyone else, so a rollback to 0.3.2 gives the admin to nobody else. Nothing
authorizes on it.

### What the seed writes

`npm run db:seed`, on a local or forced database:

- deletes the shop data and every account, as before
- writes the seven preset roles again (an edited preset gets its keys back) and deletes custom roles
- writes the Owner (`SEED_ADMIN_*`), the demo customer (`SEED_CUSTOMER_*`) and one staff test account per
  preset that has a password, each with its role
- adds one `seed.staff_seeded` row per staff account to the audit trail, and never deletes audit rows
- prints each sign-in's role and email address, never a password

A staff test account takes its password from `SEED_STAFF_PASSWORD`, or from `SEED_STAFF_<ROLE>_PASSWORD`
for one preset, where `<ROLE>` is `ADMIN`, `MANAGER`, `CATALOG`, `WAREHOUSE`, `SUPPORT` or `VIEWER`. Its
address is `SEED_STAFF_<ROLE>_EMAIL`, else `staff-admin@`, `manager@`, `catalog@`, `warehouse@`,
`support@` or `viewer@` at the domain of `SEED_ADMIN_EMAIL`. A preset with no password is skipped. The
operator chose these passwords, so the accounts are not asked to change them.

On a database that is not local, `SEED_FORCE=1` lets the seed run (see "PostgreSQL" above). There it
refuses the public demo passwords of `.env.example` for every account it creates, the Owner, the customer
and the staff test accounts, with no override, and names the variables to change. If an audit row there
names a staff member who acted in the admin, the seed also needs `SEED_WIPE_STAFF=1`, because it deletes
every staff account and custom role. The test setup sets it for `TEST_DATABASE_URL`.

### Staff accounts on a kept database: `npm run db:seed:staff`

`npm run db:seed:staff [-- --remote]` adds the staff test accounts without the seed's wipe, so it is the
way to get them on a production database:

- It puts back any preset role that is missing, and never changes one that exists, whatever staff made
  of it.
- It creates each configured staff test account (the `SEED_STAFF_*` variables above) whose address is
  free. An account that exists is reported as "exists, left unchanged".
- Each creation goes in the audit trail with "Command line" as the actor.
- With `--remote`, it refuses the public demo passwords of `.env.example`, and one password for two
  accounts, with no override: `SEED_STAFF_PASSWORD` alone gives every role the same one. Set a different
  strong `SEED_STAFF_<ROLE>_PASSWORD` for each role, for that run only, kept outside the repository.

### Break-glass: `npm run db:grant-owner`

With `EMAIL_PROVIDER=console`, as on the hosted demo, a reset link only reaches the server log, so an
Owner who forgets their password may have no way back in.
`npm run db:grant-owner -- --email <owner> [--remote] [--reset-password]` makes an existing account an
Owner, enables its sign-in and brings `User.role` in step. It records `user.role_changed` (with
`via: "break-glass"`) and `user.enabled` when they change something, with "Command line" as the actor.

With `--reset-password` it also sets a new password, typed twice at a hidden prompt: never in the
arguments or the environment, and never from a pipe (it refuses when standard input is not a terminal).
It ends the account's sessions, withdraws its reset links and records `user.password_reset` (with
`via: "break-glass"`). With `--remote` it refuses the public demo passwords.

### Which database the scripts write to

Both scripts write to `DIRECT_DATABASE_URL` when it is set, as Prisma Migrate does, else to
`DATABASE_URL`. A `file:` URL or PostgreSQL on `localhost` (`127.0.0.1`, `::1`) is local; anything else
needs `--remote`, a flag on the command, so it cannot linger in a shell the way a variable can. They print
email addresses and role names, never a password or a URL.

Two traps in Windows PowerShell:

- The `npm.ps1` shim drops a bare `--`, and npm then keeps the flags for itself. Quote it:
  `npm run db:seed:staff '--' --remote`. Without the flag the scripts refuse a remote database.
- `$env:NAME = ""` removes the variable instead of emptying it, and the scripts (like the seed and the
  Prisma CLI) then read it from `.env` again: they only fill in what the shell has not set. To point a
  run at another database, set both `DATABASE_URL` and `DIRECT_DATABASE_URL` for it.

### The audit trail

`AccessEvent` rows are written in the same transaction as the change they record, and never changed
afterwards. Triggers refuse `UPDATE` and `DELETE` on both providers (`AccessEvent_no_update` and
`AccessEvent_no_delete` on SQLite) and `TRUNCATE` on PostgreSQL (`AccessEvent_no_change` and
`AccessEvent_no_truncate`, through the function `access_event_append_only`). The seed leaves the table
alone, and `tests/unit/access-guards.test.ts` fails on code in `src/` that updates or deletes a row. Someone with the
database's credentials can still drop the triggers.

Rows are kept indefinitely, IP addresses included. Each row keeps a snapshot of the actor's and the
target's name and email and of the actor's role name, so a rename does not rewrite history. The
`details` column never holds a person's name or email (an export records `search: "yes"`, not what was
searched), so the snapshot columns are all there is to erase.

To erase a person from the trail, delete the account in the admin first (a staff account loses its role
first). Then, on PostgreSQL, with `<user id>` replaced:

```sql
BEGIN;
ALTER TABLE "AccessEvent" DISABLE TRIGGER "AccessEvent_no_change";
UPDATE "AccessEvent" SET "actorName" = 'Erased person', "actorEmail" = NULL, "ipAddress" = NULL
  WHERE "actorId" = '<user id>';
UPDATE "AccessEvent" SET "targetName" = 'Erased person', "targetEmail" = NULL
  WHERE "targetType" = 'user' AND "targetId" = '<user id>';
ALTER TABLE "AccessEvent" ENABLE TRIGGER "AccessEvent_no_change";
INSERT INTO "AccessEvent" ("id", "createdAt", "action", "outcome", "actorId", "actorName", "actorEmail",
  "actorRole", "targetType", "targetId", "targetName", "targetEmail", "details", "ipAddress")
VALUES (gen_random_uuid()::text, timezone('UTC', now()), 'audit.erased', 'done', NULL, 'Command line', NULL,
  NULL, 'user', '<user id>', 'Erased person', NULL, '{}'::jsonb, NULL);
COMMIT;
```

On SQLite, drop `AccessEvent_no_update` instead of disabling it, run the two updates, create the trigger
again exactly as the `staff_access` migration does, and write the `audit.erased` row with
`lower(hex(randomblob(16)))` as its id and `strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')` as its time, all in
one transaction. The audit log then shows "Erased a person's name and email from this log".

## Upgrading to 0.4.0

The migration `20261211215215_staff_access` is additive: 0.3.2 keeps working on a migrated database. It
adds the two `User` columns and the three tables, inserts the seven preset roles, makes every account with
`User.role = 'ADMIN'` an Owner, records one `user.role_changed` row for each (id `mig-owner-<user id>`,
actor "Migration staff_access") and creates the triggers. Customers get no row.

On a development machine, run `npm run db:generate` (the client gains the new tables), then
`npm run db:deploy`, which applies the migration and keeps your data. `npm run db:seed` afterwards
replaces everything with the demo, plus a test account for each preset that has a password.

### Rehearsal

Before production, rehearse on a local PostgreSQL database built at 0.3.2: with `DATABASE_URL` on that
database and the PostgreSQL client generated, check out `v0.3.2` and run `npm run db:setup`, then check
out 0.4.0 and run `npm run db:deploy`. Then check:

```sql
SELECT count(*) FROM "StaffRole";                                  -- 7
SELECT count(*) FROM "StaffMember";                                -- the same as the next count, at least 1
SELECT count(*) FROM "User" WHERE "role" = 'ADMIN';
SELECT count(*) FROM "AccessEvent" WHERE "id" LIKE 'mig-owner-%';  -- one per Owner
UPDATE "AccessEvent" SET "outcome" = 'done';                       -- fails: AccessEvent is append-only
TRUNCATE "AccessEvent";                                            -- fails the same way
```

and that the migrations build the schema exactly:
`npx prisma migrate diff --from-config-datasource --to-schema prisma/postgres/schema.prisma --exit-code`
(exit code 2 means they differ). `npm run db:seed:staff` should then create the configured accounts, and
report each as "exists, left unchanged" when run again.

### Production

Do these steps in this order:

1. Tell staff the admin will be unavailable for a short time.
2. Note the host's point-in-time restore mark (on Neon, the time just before the next step) in the release
   notes.
3. **Database first.** Run `npm run db:deploy` with the production `DIRECT_DATABASE_URL`. `npm run build`
   runs no migration, so this step is always manual and always first. The running 0.3.2 keeps working.
4. Deploy 0.4.0.
5. Run `npm run db:seed:staff -- --remote` (`'--'` in Windows PowerShell: see "Which database the
   scripts write to") with the production URLs and a different strong `SEED_STAFF_<ROLE>_PASSWORD` for
   each role, set for that run only and kept outside git: `--remote` refuses one password for two
   accounts. The test accounts stay enabled for testing; disable or delete them in Users when they are no
   longer needed.
6. Check as the Owner: Users lists every account, Roles shows the seven presets, the Audit log shows the
   migration's rows, a customer gets 404 at `/admin`, and the Viewer test account sees its sections and
   gets 404 at `/admin/users`.
7. If the production Owner still has the public demo password, change it at once in the account settings.
   Check that Users holds only the expected Owners.
8. Create the real staff in Users with a generated password and hand it over in person. They choose their
   own at the first sign-in.

Never run `npm run db:seed`, `db:setup` or `db:reset` against the production database. The seed deletes
the shop's data, every account and every custom role (it refuses unless forced), and `db:reset` drops and
rebuilds the whole database, audit trail included.

If the migration fails there, Prisma refuses later deploys (`P3009`). See what was applied, restore the
mark of step 2 if anything was, run
`npx prisma migrate resolve --rolled-back 20261211215215_staff_access`, and fix the migration on a
rehearsal database.

### Rollback

The SQL below is PostgreSQL's, for a production database. A local SQLite database is simpler to build
again: check out `v0.3.2`, delete `prisma/dev.db` and run `npm run db:setup`.

**Code back to 0.3.2.** No schema change is needed. Active Owners keep the admin through `User.role`, and
other staff lose it. 0.3.2 does not know `disabledAt`, so lock disabled accounts out first:

```sql
DELETE FROM "Session" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "disabledAt" IS NOT NULL);
DELETE FROM "PasswordResetToken" WHERE "userId" IN (SELECT "id" FROM "User" WHERE "disabledAt" IS NOT NULL);
-- A well-formed bcrypt hash that matches no password:
UPDATE "User" SET "passwordHash" = '$2b$12$' || repeat('.', 53) WHERE "disabledAt" IS NOT NULL;
```

An account locked this way needs a password reset once it is enabled again in 0.4.0.

**Database back to 0.3.2**, only to abandon 0.4.0 for good, after the code rollback above:

```sql
DROP TABLE "AccessEvent";
DROP FUNCTION "access_event_append_only"();
DROP TABLE "StaffMember";
DROP TABLE "StaffRole";
ALTER TABLE "User" DROP COLUMN "disabledAt", DROP COLUMN "passwordChangeRequired";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261211215215_staff_access';
```

A point-in-time restore is the last resort, because it loses every write made after the mark.

## Turso and other hosted libSQL (untested)

`DATABASE_URL="libsql://<database>-<org>.turso.io"` with `DATABASE_AUTH_TOKEN="<token>"` passes the token
to the libSQL adapter. The schema and migrations are the SQLite ones, but Prisma Migrate does not apply
migrations to a remote libSQL database: apply each `prisma/migrations/*/migration.sql` with the Turso CLI
(`turso db shell <database> < migration.sql`). None of this has been run against Turso yet. Note the
build reads the catalog over the network, like PostgreSQL.
