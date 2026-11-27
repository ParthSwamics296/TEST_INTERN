-- Add creditType to CustomFieldOption
ALTER TABLE "CustomFieldOption" ADD COLUMN IF NOT EXISTS "creditType" VARCHAR(50);
CREATE INDEX IF NOT EXISTS "CustomFieldOption_category_creditType_idx" ON "CustomFieldOption"("category", "creditType");

-- Create CreditRecord
CREATE TABLE IF NOT EXISTS "CreditRecord" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(30),
    "date" DATE NOT NULL,
    "receivedFrom" VARCHAR(200) NOT NULL,
    "fromEmployeeId" UUID,
    "projectId" UUID,
    "categoryKey" VARCHAR(80) NOT NULL,
    "particular" VARCHAR(255),
    "amount" DECIMAL(12,2) NOT NULL,
    "transactionCharge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "paymentMode" VARCHAR(50) NOT NULL DEFAULT 'NEFT',
    "location" VARCHAR(120),
    "receiptPhotoKey" VARCHAR(500),
    "remarks" TEXT,
    "status" VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED',
    "createdFrom" VARCHAR(30) NOT NULL DEFAULT 'APP',
    "createdByAccountId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CreditRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CreditRecord_code_key" UNIQUE ("code"),
    CONSTRAINT "CreditRecord_fromEmployeeId_fkey" FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CreditRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CreditRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CreditRecord_date_idx" ON "CreditRecord"("date");
CREATE INDEX IF NOT EXISTS "CreditRecord_categoryKey_idx" ON "CreditRecord"("categoryKey");
CREATE INDEX IF NOT EXISTS "CreditRecord_projectId_idx" ON "CreditRecord"("projectId");
CREATE INDEX IF NOT EXISTS "CreditRecord_fromEmployeeId_idx" ON "CreditRecord"("fromEmployeeId");
CREATE INDEX IF NOT EXISTS "CreditRecord_status_deletedAt_idx" ON "CreditRecord"("status", "deletedAt");

-- Create CreditRecordLog
CREATE TABLE IF NOT EXISTS "CreditRecordLog" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "creditId" UUID NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "changes" JSONB,
    "reason" TEXT,
    "actorAccountId" UUID,
    "actorName" VARCHAR(150) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditRecordLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CreditRecordLog_creditId_fkey" FOREIGN KEY ("creditId") REFERENCES "CreditRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreditRecordLog_actorAccountId_fkey" FOREIGN KEY ("actorAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CreditRecordLog_creditId_idx" ON "CreditRecordLog"("creditId");

-- Create CompanyOpeningBalance
CREATE TABLE IF NOT EXISTS "CompanyOpeningBalance" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "accountName" VARCHAR(100) NOT NULL DEFAULT 'Current Account',
    "asOfDate" DATE NOT NULL,
    "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "charges" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyOpeningBalance_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CompanyOpeningBalance_accountName_key" UNIQUE ("accountName")
);

-- Initialize opening balance from Tracker if not present
INSERT INTO "CompanyOpeningBalance" ("id", "accountName", "asOfDate", "openingBalance", "charges", "remarks")
VALUES (gen_random_uuid(), 'Current Account', '2026-04-01', 1103544.81, 10.00, 'Baseline opening balance from Accounts Tracker')
ON CONFLICT ("accountName") DO NOTHING;

