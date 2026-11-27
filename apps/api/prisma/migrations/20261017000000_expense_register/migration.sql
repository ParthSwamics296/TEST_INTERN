-- CreateEnum
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ExpenseStatus') THEN
        CREATE TYPE "ExpenseStatus" AS ENUM ('SUBMITTED', 'MARKED', 'RESUBMITTED', 'APPROVED', 'REJECTED');
    END IF;
END $$;

-- CreateTable ExpenseRecord
CREATE TABLE IF NOT EXISTS "ExpenseRecord" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30),
    "date" DATE NOT NULL,
    "paidByEmployeeId" UUID,
    "paidByCompany" BOOLEAN NOT NULL DEFAULT false,
    "recipientEmployeeId" UUID,
    "recipientName" VARCHAR(200),
    "projectId" UUID,
    "categoryKey" VARCHAR(80) NOT NULL,
    "particular" VARCHAR(255) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "transactionCharge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "paymentMode" VARCHAR(50) NOT NULL DEFAULT 'UPI',
    "location" VARCHAR(120),
    "productPhotoKey" VARCHAR(500),
    "invoicePhotoKey" VARCHAR(500),
    "paymentReceiptKey" VARCHAR(500),
    "latePenalty" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "markingReason" TEXT,
    "markedAt" TIMESTAMP(3),
    "markedByAccountId" UUID,
    "approvedAt" TIMESTAMP(3),
    "approvedByAccountId" UUID,
    "createdFrom" VARCHAR(30) NOT NULL DEFAULT 'WEB',
    "createdByAccountId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ExpenseRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable ExpenseApprovalLog
CREATE TABLE IF NOT EXISTS "ExpenseApprovalLog" (
    "id" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "action" "ExpenseStatus" NOT NULL,
    "reason" TEXT,
    "actorAccountId" UUID,
    "actorName" VARCHAR(150) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseApprovalLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable EmployeeOpeningBalance
CREATE TABLE IF NOT EXISTS "EmployeeOpeningBalance" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "openingBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeOpeningBalance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExpenseRecord_code_key" ON "ExpenseRecord"("code");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_date_idx" ON "ExpenseRecord"("date");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_paidByEmployeeId_idx" ON "ExpenseRecord"("paidByEmployeeId");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_projectId_idx" ON "ExpenseRecord"("projectId");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_status_deletedAt_idx" ON "ExpenseRecord"("status", "deletedAt");
CREATE INDEX IF NOT EXISTS "ExpenseRecord_categoryKey_idx" ON "ExpenseRecord"("categoryKey");
CREATE INDEX IF NOT EXISTS "ExpenseApprovalLog_expenseId_idx" ON "ExpenseApprovalLog"("expenseId");
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeOpeningBalance_employeeId_key" ON "EmployeeOpeningBalance"("employeeId");

-- AddForeignKey safely
DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_paidByEmployeeId_fkey" FOREIGN KEY ("paidByEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_recipientEmployeeId_fkey" FOREIGN KEY ("recipientEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_markedByAccountId_fkey" FOREIGN KEY ("markedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_approvedByAccountId_fkey" FOREIGN KEY ("approvedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseRecord" ADD CONSTRAINT "ExpenseRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseApprovalLog" ADD CONSTRAINT "ExpenseApprovalLog_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "ExpenseRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "ExpenseApprovalLog" ADD CONSTRAINT "ExpenseApprovalLog_actorAccountId_fkey" FOREIGN KEY ("actorAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "EmployeeOpeningBalance" ADD CONSTRAINT "EmployeeOpeningBalance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Seed Permissions for Expense Register
INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'apps.expenses.self', 'Self-Service: Access, submit, edit, and delete personal expense records (paid by/paid to is self) and track personal balance'),
  (gen_random_uuid(), 'expenses.self', 'Self-Service: Access, submit, edit, and delete personal expense records (paid by/paid to is self) and track personal balance'),
  (gen_random_uuid(), 'expenses.read', 'View all company expense records, receipts, and live imprest balances across all staff'),
  (gen_random_uuid(), 'expenses.submit', 'Submit company expense claims and upload receipt vouchers'),
  (gen_random_uuid(), 'expenses.review', 'Review, flag, and mark any employee expense claim with reasons'),
  (gen_random_uuid(), 'expenses.approve', 'Formally approve verified expenses into company accounts'),
  (gen_random_uuid(), 'expenses.manage_funds', 'Disburse company fund transfers and imprest cash across all staff'),
  (gen_random_uuid(), 'expenses.admin', 'Void/delete any expense record and configure company-wide penalty policies')
ON CONFLICT ("key") DO NOTHING;

-- Link new permissions to Administrator role if exists
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r, "Permission" p
WHERE r."name" = 'Administrator'
  AND p."key" IN (
    'apps.expenses.self',
    'expenses.self',
    'expenses.read',
    'expenses.submit',
    'expenses.review',
    'expenses.approve',
    'expenses.manage_funds',
    'expenses.admin'
  )
ON CONFLICT DO NOTHING;
