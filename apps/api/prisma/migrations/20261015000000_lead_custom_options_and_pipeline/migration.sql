-- 1. AlterEnum: Add NOT_QUALIFIED status after QUALIFIED
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'NOT_QUALIFIED' AFTER 'QUALIFIED';

-- 2. AlterTable: Add installationType and lightingTypes to Lead
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "installationType" VARCHAR(120);
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lightingTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- 3. CreateTable: CustomFieldOption
CREATE TABLE IF NOT EXISTS "CustomFieldOption" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "category" VARCHAR(60) NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "color" VARCHAR(50),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomFieldOption_pkey" PRIMARY KEY ("id")
);

-- 4. CreateIndexes for CustomFieldOption
CREATE UNIQUE INDEX IF NOT EXISTS "CustomFieldOption_category_key_key" ON "CustomFieldOption"("category", "key");
CREATE INDEX IF NOT EXISTS "CustomFieldOption_category_sortOrder_idx" ON "CustomFieldOption"("category", "sortOrder");

-- 5. Seed Permission for managing custom options / enums
INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'custom_options.manage', 'Manage custom field choices, enums, and merge options')
ON CONFLICT ("key") DO NOTHING;
