-- CreateTable
CREATE TABLE "StoreSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    "updatedBy" TEXT,

    CONSTRAINT "StoreSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AppearanceRevision" (
    "id" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "note" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppearanceRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppearanceDraft" (
    "userId" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppearanceDraft_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "AppearanceRevision_createdAt_idx" ON "AppearanceRevision"("createdAt");
