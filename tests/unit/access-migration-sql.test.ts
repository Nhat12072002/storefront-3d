import { describe, expect, it } from "vitest";

import { PRESET_ROLES } from "@/domain/access/presets";
import type { DatabaseProvider } from "@/lib/database-url";

import {
  APPEND_ONLY_MESSAGE,
  APPEND_ONLY_TRIGGERS,
  DATA_SECTION_HEADER,
  renderAccessMigrationData,
  sqlText,
} from "../../scripts/db/access-migration-sql";
import { PROVIDERS, readMigration, staffAccessMigration } from "../support/migrations";

/**
 * The staff_access twins, read as text: the DDL changes "User" in place, and the data section is
 * exactly what scripts/db/access-migration-sql.ts prints, so the preset rows are the presets of
 * src/domain/access/presets.ts. If a preset changes later, that change ships as a new data migration
 * and the preset comparison moves to it. tests/integration/access-migration.test.ts runs the SQL.
 */

/** The last migration of 0.3.2: staff_access must apply after it. */
const LAST_MIGRATION_OF_0_3 = "20261210165849_appearance_settings";

function twin(provider: DatabaseProvider): { ddl: string; data: string } {
  const sql = readMigration(provider, staffAccessMigration(provider));
  const start = sql.indexOf(DATA_SECTION_HEADER);
  if (start < 0) throw new Error(`The ${provider} twin has no data section.`);
  return { ddl: sql.slice(0, start), data: sql.slice(start) };
}

/** The statements alone: comment lines may name what the statements must not use. */
function statements(sql: string): string {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
}

const LITERAL = "'((?:[^']|'')*)'";
/** One row of the INSERT INTO "StaffRole": five text literals (the JSON one maybe cast), then the version. */
const PRESET_ROW = new RegExp(`\\(\\s*${Array(5).fill(LITERAL).join(",\\s*")}(?:::jsonb)?,\\s*(\\d+),`, "g");

const unquote = (literal: string) => literal.replaceAll("''", "'");

/** The preset rows as the SQL text spells them. */
function presetRows(data: string) {
  const start = data.indexOf('INSERT INTO "StaffRole"');
  const insert = data.slice(start, data.indexOf(";\n", start));
  return [...insert.matchAll(PRESET_ROW)].map(([, id, name, nameKey, description, permissions, version]) => ({
    id: unquote(id),
    name: unquote(name),
    nameKey: unquote(nameKey),
    description: unquote(description),
    permissions: JSON.parse(unquote(permissions)) as unknown,
    version: Number(version),
  }));
}

describe("the staff_access migration", () => {
  it("has a twin of the same name for each provider, after the last migration of 0.3", () => {
    const name = staffAccessMigration("sqlite");
    expect(staffAccessMigration("postgresql")).toBe(name);
    expect(name > LAST_MIGRATION_OF_0_3).toBe(true);
  });

  describe.each(PROVIDERS)("%s twin", (provider) => {
    const { ddl, data } = twin(provider);

    it("ends with the data section the script prints", () => {
      expect(data).toBe(renderAccessMigrationData(provider));
    });

    it("inserts the preset roles, with every key they hold", () => {
      const expected = PRESET_ROLES.map((role) => ({
        id: role.id,
        name: role.name,
        nameKey: role.nameKey,
        description: role.description,
        permissions: [...role.permissions],
        version: 1,
      }));
      expect(presetRows(data)).toEqual(expected);
    });

    it("adds the two User columns in place: no table rebuild, no enum change", () => {
      const sql = statements(ddl + data);
      expect(sql).not.toContain("new_User");
      expect(sql).not.toContain('DROP TABLE "User"');
      expect(sql).not.toContain("ALTER TYPE");
      expect(sql).toMatch(/ALTER TABLE "User" ADD COLUMN\s+"disabledAt"/);
      expect(sql).toMatch(/ADD COLUMN\s+"passwordChangeRequired" BOOLEAN NOT NULL DEFAULT false;/);
    });

    it("makes every 0.3 admin an Owner, with an event saying so", () => {
      const sql = statements(data);
      expect(sql).toMatch(/INSERT INTO "StaffMember" [^;]*SELECT "id", 'role-owner', [^;]*\sFROM "User" WHERE "role" = 'ADMIN';/);
      expect(sql).toMatch(/INSERT INTO "AccessEvent" [^;]*SELECT 'mig-owner-' \|\| "id", [^;]*\sFROM "User" WHERE "role" = 'ADMIN';/);
    });

    it("never stamps a row with CURRENT_TIMESTAMP", () => {
      expect(statements(data)).not.toContain("CURRENT_TIMESTAMP");
    });
  });

  it("stamps SQLite rows as the libSQL adapter writes DateTime: ISO text with +00:00", () => {
    const stamps = statements(twin("sqlite").data).match(/strftime\([^)]*\)/g) ?? [];
    expect(stamps.length).toBeGreaterThan(0);
    expect(new Set(stamps)).toEqual(new Set(["strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')"]));
  });

  it("stamps PostgreSQL rows in UTC whatever the session's time zone", () => {
    const sql = statements(twin("postgresql").data);
    const inUtc = sql.match(/timezone\('UTC', now\(\)\)/g) ?? [];
    expect(inUtc.length).toBeGreaterThan(0);
    expect(sql.match(/now\(\)/g)).toHaveLength(inUtc.length);
  });

  it("keeps the audit trail append-only on both", () => {
    const sqlite = statements(twin("sqlite").data);
    const refusal = `RAISE(ABORT, '${APPEND_ONLY_MESSAGE}')`;
    expect(sqlite).toContain(`CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.sqlite.update}" BEFORE UPDATE ON "AccessEvent"\nBEGIN SELECT ${refusal}; END;`);
    expect(sqlite).toContain(`CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.sqlite.delete}" BEFORE DELETE ON "AccessEvent"\nBEGIN SELECT ${refusal}; END;`);
    const postgres = statements(twin("postgresql").data);
    expect(postgres).toContain(`RAISE EXCEPTION '${APPEND_ONLY_MESSAGE}'`);
    expect(postgres).toMatch(new RegExp(`CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.postgresql.change}" BEFORE UPDATE OR DELETE ON "AccessEvent"\\s+FOR EACH ROW`));
    expect(postgres).toMatch(new RegExp(`CREATE TRIGGER "${APPEND_ONLY_TRIGGERS.postgresql.truncate}" BEFORE TRUNCATE ON "AccessEvent"\\s+FOR EACH STATEMENT`));
  });
});

describe("sqlText", () => {
  it("doubles quotes", () => {
    expect(sqlText("Lan's role")).toBe("'Lan''s role'");
  });

  it("refuses text the two dialects could read differently", () => {
    expect(() => sqlText("C:\\exports")).toThrow(/backslash/);
    expect(() => sqlText("two\nlines")).toThrow(/control/);
  });
});
