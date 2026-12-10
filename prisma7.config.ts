// Prisma CLI configuration (Prisma 7 loads this file by default).
// Environment variables are not loaded automatically by Prisma 7, hence dotenv.
//
// DATABASE_URL picks the provider (docs/DATABASES.md): a `file:` or `libsql:` URL uses the SQLite schema
// and migrations in prisma/, a `postgres://` or `postgresql://` URL the PostgreSQL ones in
// prisma/postgres/. `prisma generate` follows the same rule, so the generated client always matches the
// database the app connects to. Without a DATABASE_URL (a fresh clone's postinstall) it is SQLite.
//
// DIRECT_DATABASE_URL, when set, is what Migrate connects to instead: hosted PostgreSQL usually hands
// out a pooled URL for the app and a direct one for migrations (Neon, Supabase).
import "dotenv/config";
import { defineConfig } from "prisma/config";

import { databaseProviderOf, PRISMA_PATHS } from "./src/lib/database-url";

const databaseUrl = process.env["DATABASE_URL"];
const paths = PRISMA_PATHS[databaseUrl ? databaseProviderOf(databaseUrl) : "sqlite"];

export default defineConfig({
  schema: paths.schema,
  migrations: {
    path: paths.migrations,
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DIRECT_DATABASE_URL"] || databaseUrl,
  },
});
