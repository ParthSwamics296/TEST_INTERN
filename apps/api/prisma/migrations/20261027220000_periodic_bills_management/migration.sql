-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "PeriodicBillStatus" AS ENUM ('ACTIVE', 'DISCONTINUED', 'UPCOMING');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "PeriodicBillRecordType" AS ENUM ('INITIAL', 'BILL', 'INCREMENT', 'DISCONTINUED', 'ADJUSTMENT');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable CustomFieldOption
ALTER TABLE "CustomFieldOption" ADD COLUMN IF NOT EXISTS "managedType" VARCHAR(50) DEFAULT 'UNMANAGED';

-- AlterTable ExpenseRecord
ALTER TABLE "ExpenseRecord" ADD COLUMN IF NOT EXISTS "periodicBillId" UUID;

-- CreateTable PeriodicBill
CREATE TABLE IF NOT EXISTS "PeriodicBill" (
    "id" UUID NOT NULL,
    "billNumber" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "categoryKey" VARCHAR(80) NOT NULL,
    "categoryCode" INTEGER,
    "billingDay" INTEGER NOT NULL DEFAULT 1,
    "periodMonths" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "monthlyAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "securityDeposit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "vendorPayee" VARCHAR(200),
    "location" VARCHAR(120),
    "status" "PeriodicBillStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" DATE,
    "discontinuedDate" DATE,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PeriodicBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable PeriodicBillRecord
CREATE TABLE IF NOT EXISTS "PeriodicBillRecord" (
    "id" UUID NOT NULL,
    "periodicBillId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "PeriodicBillRecordType" NOT NULL DEFAULT 'BILL',
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "periodMonths" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "remarks" TEXT,
    "entryBy" VARCHAR(100),
    "createdByAccountId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodicBillRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PeriodicBill_billNumber_key" ON "PeriodicBill"("billNumber");
CREATE INDEX IF NOT EXISTS "PeriodicBill_categoryKey_idx" ON "PeriodicBill"("categoryKey");
CREATE INDEX IF NOT EXISTS "PeriodicBill_status_deletedAt_idx" ON "PeriodicBill"("status", "deletedAt");
CREATE INDEX IF NOT EXISTS "PeriodicBill_billingDay_idx" ON "PeriodicBill"("billingDay");
CREATE INDEX IF NOT EXISTS "PeriodicBillRecord_periodicBillId_date_idx" ON "PeriodicBillRecord"("periodicBillId", "date");
CREATE INDEX IF NOT EXISTS "PeriodicBillRecord_type_idx" ON "PeriodicBillRecord"("type");
CREATE INDEX IF NOT EXISTS "PeriodicBillRecord_date_idx" ON "PeriodicBillRecord"("date");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_periodicBillId_idx" ON "ExpenseRecord"("periodicBillId");

-- AddForeignKey ExpenseRecord -> PeriodicBill
DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_periodicBillId_fkey" FOREIGN KEY ("periodicBillId") REFERENCES "PeriodicBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey PeriodicBill -> UserAccount
DO $$ BEGIN
    ALTER TABLE "PeriodicBill" ADD CONSTRAINT "PeriodicBill_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey PeriodicBillRecord -> PeriodicBill
DO $$ BEGIN
    ALTER TABLE "PeriodicBillRecord" ADD CONSTRAINT "PeriodicBillRecord_periodicBillId_fkey" FOREIGN KEY ("periodicBillId") REFERENCES "PeriodicBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AddForeignKey PeriodicBillRecord -> UserAccount
DO $$ BEGIN
    ALTER TABLE "PeriodicBillRecord" ADD CONSTRAINT "PeriodicBillRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
