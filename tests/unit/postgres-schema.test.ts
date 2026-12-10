import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  normaliseNewlines,
  POSTGRES_SCHEMA,
  renderPostgresSchema,
  SOURCE_SCHEMA,
} from "../../scripts/db/postgres-schema";
import { databaseProviderOf, PRISMA_PATHS } from "../../src/lib/database-url";

/**
 * prisma/schema.prisma is the one source of the models; the PostgreSQL schema and migrations must
 * follow it (docs/DATABASES.md).
 */
function read(file: string): string {
  return normaliseNewlines(readFileSync(path.resolve(file), "utf8"));
}

function migrationNames(folder: string): string[] {
  return readdirSync(path.resolve(folder), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

describe("PostgreSQL schema", () => {
  it("is generated from the SQLite schema and committed up to date", () => {
    // On failure: run `npm run db:schema:postgres` and commit prisma/postgres/schema.prisma.
    expect(read(POSTGRES_SCHEMA)).toBe(renderPostgresSchema(read(SOURCE_SCHEMA)));
  });

  it("differs from the source only in the provider and the client output path", () => {
    const rendered = renderPostgresSchema(read(SOURCE_SCHEMA));
    expect(rendered).toMatch(/datasource db \{\s*provider = "postgresql"\s*\}/);
    expect(rendered).toContain('output   = "../../src/generated/prisma"');
    expect(rendered).not.toContain('"sqlite"');
  });

  it("refuses a source it does not recognise", () => {
    expect(() => renderPostgresSchema('datasource db {\n  provider = "mysql"\n}\n')).toThrow(/datasource provider/);
  });

  it("has a PostgreSQL migration for every SQLite migration, under the same name", () => {
    // On failure: create the PostgreSQL twin of the new migration (docs/DATABASES.md, "Adding a migration").
    expect(migrationNames(PRISMA_PATHS.postgresql.migrations)).toEqual(migrationNames(PRISMA_PATHS.sqlite.migrations));
  });

  it("locks each migrations folder to its provider", () => {
    expect(read(`${PRISMA_PATHS.sqlite.migrations}/migration_lock.toml`)).toContain('provider = "sqlite"');
    expect(read(`${PRISMA_PATHS.postgresql.migrations}/migration_lock.toml`)).toContain('provider = "postgresql"');
  });
});

describe("databaseProviderOf", () => {
  it("reads the provider from the URL scheme", () => {
    expect(databaseProviderOf("file:./prisma/dev.db")).toBe("sqlite");
    expect(databaseProviderOf("libsql://sotto-demo.turso.io")).toBe("sqlite");
    expect(databaseProviderOf("postgresql://sotto@localhost:5432/sotto")).toBe("postgresql");
    expect(databaseProviderOf("POSTGRES://sotto@db.example.com/sotto?sslmode=require")).toBe("postgresql");
  });

  it("refuses other databases without printing the URL", () => {
    expect(() => databaseProviderOf("mysql://root:hunter22@localhost/sotto")).toThrow(/"mysql:"/);
    expect(() => databaseProviderOf("mysql://root:hunter22@localhost/sotto")).not.toThrow(/hunter22/);
    expect(() => databaseProviderOf("./prisma/dev.db")).toThrow(/no scheme/);
  });
});
