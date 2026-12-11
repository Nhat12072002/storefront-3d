-- AlterTable. Written by hand: for a required column Prisma rebuilds the table on SQLite, and
-- dropping the old "User" could cascade to its sessions, addresses, carts and wishlists. Two plain
-- ADD COLUMNs leave every row where it is.
ALTER TABLE "User" ADD COLUMN "disabledAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "passwordChangeRequired" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StaffRole" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "permissions" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "StaffMember" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "roleId" TEXT NOT NULL,
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT,
    CONSTRAINT "StaffMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StaffMember_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "StaffRole" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AccessEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorEmail" TEXT,
    "actorRole" TEXT,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "targetName" TEXT NOT NULL,
    "targetEmail" TEXT,
    "details" JSONB NOT NULL,
    "ipAddress" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffRole_nameKey_key" ON "StaffRole"("nameKey");

-- CreateIndex
CREATE INDEX "StaffMember_roleId_idx" ON "StaffMember"("roleId");

-- CreateIndex
CREATE INDEX "AccessEvent_createdAt_idx" ON "AccessEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AccessEvent_targetType_targetId_createdAt_idx" ON "AccessEvent"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "AccessEvent_actorId_createdAt_idx" ON "AccessEvent"("actorId", "createdAt");

-- ===== Data: printed by scripts/db/access-migration-sql.ts =====
-- DateTime text must match the libSQL adapter (arg.toISOString().replace("Z", "+00:00")), or text
-- comparisons in date filters go wrong. Never CURRENT_TIMESTAMP here: it writes
-- "2026-12-12 09:00:00", with no zone and no milliseconds.

-- The preset roles, in the order the roles list shows them. The Owner stores no keys: it holds
-- every key in code, now and later.
INSERT INTO "StaffRole" ("id", "name", "nameKey", "description", "permissions", "version", "createdAt", "updatedAt") VALUES
    ('role-owner', 'Owner', 'owner', 'Every permission, now and later. Cannot be changed or deleted.',
     '[]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-admin', 'Admin', 'admin', 'Runs the whole shop and the staff below Admin.',
     '["appearance.edit","appearance.view","audit.view","categories.manage","categories.view","coupons.manage","coupons.view","customers.manage","customers.view","messages.manage","messages.view","newsletter.export","newsletter.manage","newsletter.view","orders.cancel","orders.fulfil","orders.mark_paid","orders.note","orders.refund","orders.view","products.archive","products.create","products.edit","products.pictures","products.price","products.publish","products.stock","products.view","reports.view","reviews.moderate","reviews.view","roles.manage","roles.view","seasons.edit","seasons.view","users.assign_role","users.create","users.delete","users.disable","users.reset_password","users.sign_out","users.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-manager', 'Manager', 'manager', 'Runs the shop day to day.',
     '["appearance.view","categories.manage","categories.view","coupons.manage","coupons.view","customers.manage","customers.view","messages.manage","messages.view","newsletter.manage","newsletter.view","orders.cancel","orders.fulfil","orders.note","orders.view","products.archive","products.create","products.edit","products.pictures","products.price","products.publish","products.stock","products.view","reports.view","reviews.moderate","reviews.view","seasons.edit","seasons.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-catalog', 'Catalog editor', 'catalog editor', 'Writes product pages and pictures and keeps categories in order.',
     '["categories.manage","categories.view","products.edit","products.pictures","products.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-warehouse', 'Warehouse', 'warehouse', 'Packs and ships orders and counts stock.',
     '["orders.fulfil","orders.note","orders.view","products.stock","products.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-support', 'Support', 'support', 'Answers customers.',
     '["customers.manage","customers.view","messages.manage","messages.view","newsletter.manage","newsletter.view","orders.note","orders.view","reviews.moderate","reviews.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')),
    ('role-viewer', 'Viewer', 'viewer', 'Sees every shop area and changes nothing.',
     '["appearance.view","categories.view","coupons.view","customers.view","messages.view","newsletter.view","orders.view","products.view","reports.view","reviews.view","seasons.view"]', 1, strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'));

-- Every 0.3 admin becomes an Owner. Customers stay customers: no row.
INSERT INTO "StaffMember" ("userId", "roleId", "assignedAt", "assignedById")
SELECT "id", 'role-owner', strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), NULL FROM "User" WHERE "role" = 'ADMIN';

-- The audit log starts with how each Owner got the role.
INSERT INTO "AccessEvent" ("id", "createdAt", "action", "outcome", "actorId", "actorName", "actorEmail", "actorRole",
    "targetType", "targetId", "targetName", "targetEmail", "details", "ipAddress")
SELECT 'mig-owner-' || "id", strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now'), 'user.role_changed', 'done',
    NULL, 'Migration staff_access', NULL, NULL,
    'user', "id", "firstName" || ' ' || "lastName", "email", '{"from":null,"to":{"id":"role-owner","name":"Owner"},"via":"migration"}', NULL
FROM "User" WHERE "role" = 'ADMIN';

-- Append-only audit trail. (A DELETE trigger also turns off SQLite's truncate optimization, so a
-- DELETE without WHERE runs it too.) A table rebuild drops triggers: a later migration that
-- redefines "AccessEvent" must create them again.
CREATE TRIGGER "AccessEvent_no_update" BEFORE UPDATE ON "AccessEvent"
BEGIN SELECT RAISE(ABORT, 'AccessEvent is append-only'); END;
CREATE TRIGGER "AccessEvent_no_delete" BEFORE DELETE ON "AccessEvent"
BEGIN SELECT RAISE(ABORT, 'AccessEvent is append-only'); END;
