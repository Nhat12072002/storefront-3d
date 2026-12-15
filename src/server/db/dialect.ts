import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { databaseProvider } from "@/lib/db";

/**
 * The few places where SQLite and PostgreSQL need different queries (docs/DATABASES.md). Everything
 * else is portable Prisma, or raw SQL kept to what both dialects share.
 */

export const isPostgres: boolean = databaseProvider === "postgresql";

/** A `contains` filter for Prisma string columns that matches the text in any letter case. */
export interface TextContainsFilter {
  contains: string;
  mode?: Prisma.QueryMode;
}

/**
 * Case-insensitive "contains" for admin searches. SQLite's LIKE, which `contains` becomes, already
 * ignores ASCII case (and rejects `mode`); PostgreSQL's LIKE does not, so it asks for ILIKE. Neither folds
 * the case of letters outside ASCII on SQLite: a column that must match them is kept in lower case and
 * searched with lower-case text instead (Product.searchText).
 */
export function textContains(text: string): TextContainsFilter {
  return isPostgres ? { contains: text, mode: "insensitive" } : { contains: text };
}

/**
 * Case-insensitive "contains" on a top-level string property of a Json column, as `textContains` for
 * plain columns. The two clients spell the property path differently (a JSONPath string on SQLite, a
 * list of keys on PostgreSQL), so the filter is built for the database in use and typed as either.
 */
export function jsonTextContains(key: string, text: string): Prisma.JsonFilter {
  const filter = isPostgres
    ? { path: [key], string_contains: text, mode: "insensitive" }
    : { path: `$.${key}`, string_contains: text };
  return filter as unknown as Prisma.JsonFilter;
}

/**
 * The UTC calendar day of a DateTime column as "YYYY-MM-DD" text. Prisma stores DateTime in UTC on both:
 * as ISO-8601 text on SQLite, which `date()` cuts to the day, and as `timestamp(3)` on PostgreSQL.
 */
export function utcDayOf(column: Prisma.Sql): Prisma.Sql {
  return isPostgres ? Prisma.sql`to_char(${column}, 'YYYY-MM-DD')` : Prisma.sql`date(${column})`;
}

/**
 * The one order in which transactions take rows of a table: by id, as plain code-unit comparison. Every
 * transaction that writes several rows of a table (stock, sales counts, these locks) goes in this order,
 * so two of them never wait for each other in a circle.
 */
export function compareLockOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Tables whose rows a transaction locks before it reads what it is about to change. */
export type LockableTable = "Coupon" | "Product" | "ProductCategory" | "StaffRole" | "User";

/**
 * Lock rows until the transaction ends, so a read-then-write on what they guard (a product's rating or
 * pictures, a coupon's per-customer uses, an address book's defaults, and, through the Owner role's
 * row, every access write) cannot interleave with another transaction doing the same. Ids are locked
 * in compareLockOrder's order (COLLATE "C" is the same byte order), so two transactions never
 * deadlock on them.
 *
 * PostgreSQL runs transactions side by side (READ COMMITTED): `SELECT ... FOR NO KEY UPDATE` makes the
 * second one wait for the first to commit, and its later reads then see what the first wrote. (Unlike
 * FOR UPDATE, it does not hold up inserts that only point at the row, such as an order's items.) SQLite needs
 * nothing: the libSQL adapter runs one transaction at a time per process, and SQLite itself lets one
 * write at a time and fails (SQLITE_BUSY) a transaction whose reads another one changed, rather than
 * letting it overwrite them.
 */
export async function lockRowsForUpdate(
  tx: Prisma.TransactionClient,
  table: LockableTable,
  ids: readonly string[],
): Promise<void> {
  if (!isPostgres || ids.length === 0) return;
  const ordered = [...new Set(ids)].sort(compareLockOrder);
  await tx.$queryRaw`SELECT 1 FROM ${Prisma.raw(`"${table}"`)} WHERE "id" IN (${Prisma.join(ordered)}) ORDER BY "id" COLLATE "C" FOR NO KEY UPDATE`;
}
