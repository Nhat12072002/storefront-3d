/**
 * A throwaway SQLite database in the OS temp folder, for tests that must not touch the shared test
 * database: built by replaying committed migrations, as a database upgraded release by release is.
 * Raw SQL goes through @libsql/client, the driver under Prisma's libSQL adapter.
 */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import { createClient, type Client } from "@libsql/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

import { PrismaClient } from "@/generated/prisma/client";

import { readMigration } from "../../support/migrations";

export interface ScratchSqlite {
  /** Raw SQL, outside Prisma. */
  client: Client;
  /** Applies SQLite migrations in order, each as one script, as Prisma Migrate does. */
  migrate: (names: readonly string[]) => Promise<void>;
  /** A Prisma client on the same file, disconnected by close(). */
  prisma: () => PrismaClient;
  close: () => Promise<void>;
}

/**
 * libSQL lets go of a file only once the statements it prepared are garbage-collected, and Windows
 * will not delete an open file, so collect first (jest-leak-detector reaches `gc` the same way). The
 * folder is in the OS temp directory: a removal that still fails is left to the OS.
 */
async function removeFolder(folder: string): Promise<void> {
  setFlagsFromString("--expose-gc");
  const collectGarbage = runInNewContext("gc") as () => void;
  collectGarbage();
  await new Promise((resolve) => setTimeout(resolve, 50));
  collectGarbage();
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  } catch {
    // Left for the OS to clear with the rest of its temp folder.
  }
}

export function createScratchSqlite(label: string): ScratchSqlite {
  const folder = mkdtempSync(path.join(os.tmpdir(), `sotto-${label}-`));
  const url = `file:${path.join(folder, "scratch.db").replaceAll("\\", "/")}`;
  const client = createClient({ url });
  const prismaClients: PrismaClient[] = [];
  return {
    client,
    async migrate(names) {
      for (const name of names) await client.executeMultiple(readMigration("sqlite", name));
    },
    prisma() {
      const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
      prismaClients.push(prisma);
      return prisma;
    },
    async close() {
      await Promise.all(prismaClients.map((prisma) => prisma.$disconnect()));
      client.close();
      await removeFolder(folder);
    },
  };
}
