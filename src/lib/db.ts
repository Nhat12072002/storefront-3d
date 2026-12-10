import "server-only";

import { PrismaClient } from "@/generated/prisma/client";

import { createDriverAdapter } from "./db-adapter";
import { databaseProviderOf, type DatabaseProvider } from "./database-url";

/**
 * Single PrismaClient per server process, on SQLite or PostgreSQL as DATABASE_URL says
 * (docs/DATABASES.md). In development Next.js hot-reloads modules, so the instance is cached on
 * globalThis to avoid exhausting SQLite file handles and PostgreSQL connections.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function readDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and run `npm run db:setup`.");
  }
  return url;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    adapter: createDriverAdapter(readDatabaseUrl()),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

/** The database behind `db`, for the few queries written differently per provider (src/server/db/dialect.ts). */
export const databaseProvider: DatabaseProvider = databaseProviderOf(readDatabaseUrl());
