/**
 * Seeds the SOTTO demo: the catalog, the admin and demo customer, sixty more customers, a year of
 * orders, reviews, newsletter subscribers and contact messages. Run it with `npm run db:seed`.
 *
 * Every row is rebuilt from the files in prisma/seed-data: random choices come from named streams
 * and every date is measured from midnight UTC today, so two runs on the same day write identical
 * rows. The seed deletes everything first, which is why it refuses production and remote databases
 * unless SEED_FORCE=1 is set.
 */
import "dotenv/config";

import { buildSeedDataset, type SeedDataset } from "./seed-data/build/dataset";
import { assertSafeToSeed, createSeedClient, readSeedTarget } from "./seed-data/support/client";
import { startOfUtcDay } from "./seed-data/support/clock";
import { SeedConfigError } from "./seed-data/support/errors";
import { readSeedLogins, type SeedLogins } from "./seed-data/support/logins";
import { hashSeedPassword } from "./seed-data/support/passwords";
import { replaceDatabase } from "./seed-data/support/write";

const SUMMARY_TABLES: ReadonlyArray<readonly [label: string, rows: (dataset: SeedDataset) => readonly unknown[]]> = [
  ["Users", (dataset) => dataset.users],
  ["Staff members", (dataset) => dataset.staffMembers],
  ["Addresses", (dataset) => dataset.addresses],
  ["Brands", (dataset) => dataset.brands],
  ["Categories", (dataset) => dataset.categories],
  ["Collections", (dataset) => dataset.collections],
  ["Products", (dataset) => dataset.products],
  ["Variants", (dataset) => dataset.variants],
  ["Product images", (dataset) => dataset.images],
  ["Shipping methods", (dataset) => dataset.shippingMethods],
  ["Coupons", (dataset) => dataset.coupons],
  ["Orders", (dataset) => dataset.orders],
  ["Order items", (dataset) => dataset.orderItems],
  ["Order events", (dataset) => dataset.orderEvents],
  ["Payments", (dataset) => dataset.payments],
  ["Reviews", (dataset) => dataset.reviews],
  ["Newsletter subscribers", (dataset) => dataset.newsletterSubscribers],
  ["Contact messages", (dataset) => dataset.contactMessages],
];

/** Counts and the two sign-in emails. Passwords are never printed: they stay in the environment. */
function printSummary(dataset: SeedDataset, logins: SeedLogins, elapsedMs: number): void {
  const width = Math.max(...SUMMARY_TABLES.map(([label]) => label.length));
  console.log(`Seeded the SOTTO demo in ${(elapsedMs / 1000).toFixed(1)} s.`);
  for (const [label, rows] of SUMMARY_TABLES) console.log(`  ${label.padEnd(width)}  ${rows(dataset).length}`);
  console.log(`Admin sign-in:    ${logins.admin.email} (password from SEED_ADMIN_PASSWORD)`);
  console.log(`Customer sign-in: ${logins.customer.email} (password from SEED_CUSTOMER_PASSWORD)`);
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const target = readSeedTarget(process.env);
  assertSafeToSeed(target);
  const logins = readSeedLogins(process.env);
  const [adminHash, customerHash] = await Promise.all([
    hashSeedPassword(logins.admin.password, logins.admin.email),
    hashSeedPassword(logins.customer.password, logins.customer.email),
  ]);
  const dataset = buildSeedDataset({
    now: startOfUtcDay(new Date()),
    accounts: {
      admin: { email: logins.admin.email, passwordHash: adminHash },
      customer: { email: logins.customer.email, passwordHash: customerHash },
    },
  });
  const client = createSeedClient(target.databaseUrl);
  try {
    await replaceDatabase(client, dataset);
  } finally {
    await client.$disconnect();
  }
  printSummary(dataset, logins, Date.now() - startedAt);
}

main().catch((error: unknown) => {
  // A configuration problem explains itself; anything else gets its stack for debugging.
  console.error(error instanceof SeedConfigError ? `Seed failed: ${error.message}` : error);
  process.exitCode = 1;
});
