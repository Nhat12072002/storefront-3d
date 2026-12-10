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
 * transaction that writes several rows of a table (stock, sales counts) goes in this order, so two of
 * them never wait for each other in a circle.
 */
export function compareLockOrder(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
