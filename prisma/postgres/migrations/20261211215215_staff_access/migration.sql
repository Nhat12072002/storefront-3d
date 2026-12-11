-- AlterTable
ALTER TABLE "User" ADD COLUMN     "disabledAt" TIMESTAMP(3),
ADD COLUMN     "passwordChangeRequired" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StaffRole" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "permissions" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffMember" (
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT,

    CONSTRAINT "StaffMember_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "AccessEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
    "ipAddress" TEXT,

    CONSTRAINT "AccessEvent_pkey" PRIMARY KEY ("id")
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

-- AddForeignKey
ALTER TABLE "StaffMember" ADD CONSTRAINT "StaffMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffMember" ADD CONSTRAINT "StaffMember_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "StaffRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== Data: printed by scripts/db/access-migration-sql.ts =====
-- DateTime is timestamp(3) holding UTC: timezone('UTC', now()) is UTC whatever the session's
-- TimeZone, where now() alone would be cast to the session's local time.

-- The preset roles, in the order the roles list shows them. The Owner stores no keys: it holds
-- every key in code, now and later.
INSERT INTO "StaffRole" ("id", "name", "nameKey", "description", "permissions", "version", "createdAt", "updatedAt") VALUES
    ('role-owner', 'Owner', 'owner', 'Every permission, now and later. Cannot be changed or deleted.',
     '[]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-admin', 'Admin', 'admin', 'Runs the whole shop and the staff below Admin.',
     '["appearance.edit","appearance.view","audit.view","categories.manage","categories.view","coupons.manage","coupons.view","customers.manage","customers.view","messages.manage","messages.view","newsletter.export","newsletter.manage","newsletter.view","orders.cancel","orders.fulfil","orders.mark_paid","orders.note","orders.refund","orders.view","products.archive","products.create","products.edit","products.pictures","products.price","products.publish","products.stock","products.view","reports.view","reviews.moderate","reviews.view","roles.manage","roles.view","seasons.edit","seasons.view","users.assign_role","users.create","users.delete","users.disable","users.reset_password","users.sign_out","users.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-manager', 'Manager', 'manager', 'Runs the shop day to day.',
     '["appearance.view","categories.manage","categories.view","coupons.manage","coupons.view","customers.manage","customers.view","messages.manage","messages.view","newsletter.manage","newsletter.view","orders.cancel","orders.fulfil","orders.note","orders.view","products.archive","products.create","products.edit","products.pictures","products.price","products.publish","products.stock","products.view","reports.view","reviews.moderate","reviews.view","seasons.edit","seasons.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-catalog', 'Catalog editor', 'catalog editor', 'Writes product pages and pictures and keeps categories in order.',
     '["categories.manage","categories.view","products.edit","products.pictures","products.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-warehouse', 'Warehouse', 'warehouse', 'Packs and ships orders and counts stock.',
     '["orders.fulfil","orders.note","orders.view","products.stock","products.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-support', 'Support', 'support', 'Answers customers.',
     '["customers.manage","customers.view","messages.manage","messages.view","newsletter.manage","newsletter.view","orders.note","orders.view","reviews.moderate","reviews.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now())),
    ('role-viewer', 'Viewer', 'viewer', 'Sees every shop area and changes nothing.',
     '["appearance.view","categories.view","coupons.view","customers.view","messages.view","newsletter.view","orders.view","products.view","reports.view","reviews.view","seasons.view"]'::jsonb, 1, timezone('UTC', now()), timezone('UTC', now()));

-- Every 0.3 admin becomes an Owner. Customers stay customers: no row.
INSERT INTO "StaffMember" ("userId", "roleId", "assignedAt", "assignedById")
SELECT "id", 'role-owner', timezone('UTC', now()), NULL FROM "User" WHERE "role" = 'ADMIN';

-- The audit log starts with how each Owner got the role.
INSERT INTO "AccessEvent" ("id", "createdAt", "action", "outcome", "actorId", "actorName", "actorEmail", "actorRole",
    "targetType", "targetId", "targetName", "targetEmail", "details", "ipAddress")
SELECT 'mig-owner-' || "id", timezone('UTC', now()), 'user.role_changed', 'done',
    NULL, 'Migration staff_access', NULL, NULL,
    'user', "id", "firstName" || ' ' || "lastName", "email", '{"from":null,"to":{"id":"role-owner","name":"Owner"},"via":"migration"}'::jsonb, NULL
FROM "User" WHERE "role" = 'ADMIN';

-- Append-only audit trail: no UPDATE, DELETE or TRUNCATE.
CREATE FUNCTION "access_event_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'AccessEvent is append-only'; END;
$$;
CREATE TRIGGER "AccessEvent_no_change" BEFORE UPDATE OR DELETE ON "AccessEvent"
    FOR EACH ROW EXECUTE FUNCTION "access_event_append_only"();
CREATE TRIGGER "AccessEvent_no_truncate" BEFORE TRUNCATE ON "AccessEvent"
    FOR EACH STATEMENT EXECUTE FUNCTION "access_event_append_only"();
