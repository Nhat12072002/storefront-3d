/**
 * Seeds the SOTTO demo: the catalog, the admin (an Owner) and demo customer, a test account for each
 * staff preset that has a SEED_STAFF_* password, sixty more customers, a year of orders, reviews,
 * newsletter subscribers and contact messages. Run it with `npm run db:seed`.
 *
 * Every row is rebuilt from the files in prisma/seed-data: random choices come from named streams
 * and every date is measured from midnight UTC today, so two runs on the same day write identical
 * rows. The access audit trail is the exception: it is never wiped, and each run adds a row per staff
 * account. The seed deletes everything else first, which is why it refuses production and remote
 * databases unless SEED_FORCE=1 is set, and a remote one where staff have used the admin unless
 * SEED_WIPE_STAFF=1 is set as well. On a database that is not local it also refuses the public demo
 * passwords of .env.example, with no override.
 */
import "dotenv/config";

import { buildSeedDataset, type SeedDataset } from "./seed-data/build/dataset";
import { assertSafeToSeed, countStaffActions, createSeedClient, readSeedTarget } from "./seed-data/support/client";
import { startOfUtcDay } from "./seed-data/support/clock";
import { SeedConfigError } from "./seed-data/support/errors";
import { assertNoPublicSeedPasswords, describeSignIns, readSeedLogins, type SeedLogins } from "./seed-data/support/logins";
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

/**
 * Counts, then each sign-in's role and email address. Passwords are never printed: they stay in the
 * SEED_* variables.
 */
function printSummary(dataset: SeedDataset, logins: SeedLogins, elapsedMs: number): void {
  const width = Math.max(...SUMMARY_TABLES.map(([label]) => label.length));
  console.log(`Seeded the SOTTO demo in ${(elapsedMs / 1000).toFixed(1)} s.`);
  for (const [label, rows] of SUMMARY_TABLES) console.log(`  ${label.padEnd(width)}  ${rows(dataset).length}`);
  const signIns = describeSignIns(logins);
  const roleWidth = Math.max(...signIns.map((line) => line.role.length));
  console.log("Sign-ins (passwords from the SEED_* variables):");
  for (const line of signIns) console.log(`  ${line.role.padEnd(roleWidth)}  ${line.text}`);
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  const target = readSeedTarget(process.env);
  const client = createSeedClient(target.databaseUrl);
  try {
    await assertSafeToSeed(target, () => countStaffActions(client));
    const logins = readSeedLogins(process.env);
    assertNoPublicSeedPasswords(target, logins);
    const [adminHash, customerHash, ...staffHashes] = await Promise.all([
      hashSeedPassword(logins.admin.password, logins.admin.email),
      hashSeedPassword(logins.customer.password, logins.customer.email),
      ...logins.staff.map((login) => hashSeedPassword(login.password, login.email)),
    ]);
    const staff = logins.staff.map((login, index) => ({ roleId: login.roleId, email: login.email, passwordHash: staffHashes[index] }));
    const dataset = buildSeedDataset({
      now: startOfUtcDay(new Date()),
      accounts: {
        admin: { email: logins.admin.email, passwordHash: adminHash },
        customer: { email: logins.customer.email, passwordHash: customerHash },
        staff,
      },
    });
    await replaceDatabase(client, dataset);
    printSummary(dataset, logins, Date.now() - startedAt);
  } finally {
    await client.$disconnect();
  }
}

main().catch((error: unknown) => {
  // A configuration problem explains itself; anything else gets its stack for debugging.
  console.error(error instanceof SeedConfigError ? `Seed failed: ${error.message}` : error);
  process.exitCode = 1;
});
