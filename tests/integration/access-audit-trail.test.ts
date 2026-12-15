import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { databaseProvider, db } from "@/lib/db";

import { APPEND_ONLY_MESSAGE, APPEND_ONLY_TRIGGERS } from "../../scripts/db/access-migration-sql";
import { hasSeededDatabase } from "../setup/test-db";

/**
 * The audit trail of the test database, which every migration built: its append-only triggers are
 * still there and refuse to change or delete a row. Prisma's diff ignores triggers, and a later SQLite
 * migration that rebuilds "AccessEvent" would drop them without a word, so this is what notices.
 * Audit rows can never be deleted: each run adds one row and looks at nothing else.
 */

async function triggersOnAccessEvent(): Promise<string[]> {
  const rows =
    databaseProvider === "postgresql"
      ? await db.$queryRaw<{ name: string }[]>`
          SELECT "tgname"::text AS "name" FROM "pg_trigger"
          WHERE "tgrelid" = '"AccessEvent"'::regclass AND NOT "tgisinternal"`
      : await db.$queryRaw<{ name: string }[]>`
          SELECT "name" FROM "sqlite_master" WHERE "type" = 'trigger' AND "tbl_name" = 'AccessEvent'`;
  return rows.map((row) => row.name).sort();
}

describe.skipIf(!hasSeededDatabase)("the access audit trail", () => {
  it("keeps its append-only triggers", async () => {
    expect(await triggersOnAccessEvent()).toEqual(Object.values(APPEND_ONLY_TRIGGERS[databaseProvider]).sort());
  });

  it("refuses to change or delete a row", async () => {
    const id = `test-trail-${randomUUID()}`;
    await db.accessEvent.create({
      data: { id, action: "user.enabled", outcome: "done", actorName: "Audit trail test", targetType: "user", targetName: "Nobody", details: {} },
    });
    await expect(db.$executeRaw`UPDATE "AccessEvent" SET "outcome" = 'refused' WHERE "id" = ${id}`).rejects.toThrow(
      APPEND_ONLY_MESSAGE,
    );
    await expect(db.$executeRaw`DELETE FROM "AccessEvent" WHERE "id" = ${id}`).rejects.toThrow(APPEND_ONLY_MESSAGE);
    expect(await db.accessEvent.findUnique({ where: { id }, select: { outcome: true } })).toEqual({ outcome: "done" });
  });

  it.runIf(databaseProvider === "postgresql")("refuses to empty the table", async () => {
    await expect(db.$executeRaw`TRUNCATE "AccessEvent"`).rejects.toThrow(APPEND_ONLY_MESSAGE);
  });
});
