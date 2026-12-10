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
   when `NODE_ENV=production`) unless `SEED_FORCE=1` is set. A production store runs `npm run db:deploy`
   only, and never the seed.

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
database. Give the tests a database of their own: the setup seeds it, which empties it first.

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
does the same with two saves of one product's pictures.

End-to-end tests run against a production build on a fresh database, whichever the provider: sign-in is
rate limited (8 attempts per email per 15 minutes) and the counts live in the database.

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
   add plans again), and deleting a coupon only while no order used it (its usage count is part of the
   condition). Foreign keys keep a product from landing in a category deleted at the same moment.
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
4. **One lock order.** Transactions that write several rows take inventory by variant id, then products
   by id, then the coupon (checkout, order cancellation, a product sheet's stock edits), so they queue
   instead of deadlocking. A deadlock or serialization failure that still happens is error `P2034` on
   both providers, and checkout retries it. Checkout reads the picture each order item keeps once it
   holds the products, so a pictures save (which locks the product first) cannot delete that file
   before the order shows it.

Serializable isolation would also have done, at the price of retrying every transaction on conflict;
the four patterns above keep the default isolation level and make the rare waits explicit.

## Turso and other hosted libSQL (untested)

`DATABASE_URL="libsql://<database>-<org>.turso.io"` with `DATABASE_AUTH_TOKEN="<token>"` passes the token
to the libSQL adapter. The schema and migrations are the SQLite ones, but Prisma Migrate does not apply
migrations to a remote libSQL database: apply each `prisma/migrations/*/migration.sql` with the Turso CLI
(`turso db shell <database> < migration.sql`). None of this has been run against Turso yet. Note the
build reads the catalog over the network, like PostgreSQL.
