-- CreateEnum
CREATE TYPE "WageRecordType" AS ENUM ('DAILY_WAGE', 'PAYMENT', 'ADJUSTMENT', 'OPENING_BALANCE');

-- CreateTable
CREATE TABLE "EmployeeWageProfile" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "hourlyRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "standardDailyHours" DECIMAL(5,2) NOT NULL DEFAULT 8,
    "overtimeHourlyRate" DECIMAL(12,2),
    "openingBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paymentMethod" VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
    "bankName" VARCHAR(120),
    "ifscCode" VARCHAR(20),
    "accountNumber" VARCHAR(50),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeWageProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWageEntry" (
    "id" UUID NOT NULL,
    "wageProfileId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "projectId" UUID,
    "date" DATE NOT NULL,
    "hourlyRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "standardHours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "overtimeHours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "totalHours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "standardWage" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "overtimePay" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "offDayPay" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "adjustment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "penalties" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossWage" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "advanceDeduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fundPenalty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "netWage" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "status" VARCHAR(30) NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdByAccountId" UUID,

    CONSTRAINT "DailyWageEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WageRecord" (
    "id" UUID NOT NULL,
    "wageProfileId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "dailyWageEntryId" UUID,
    "projectId" UUID,
    "date" DATE NOT NULL,
    "type" "WageRecordType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "amountPaid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paymentMethod" VARCHAR(50),
    "referenceNumber" VARCHAR(100),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,

    CONSTRAINT "WageRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeWageProfile_employeeId_key" ON "EmployeeWageProfile"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeWageProfile_employeeId_idx" ON "EmployeeWageProfile"("employeeId");

-- CreateIndex
CREATE INDEX "DailyWageEntry_employeeId_date_idx" ON "DailyWageEntry"("employeeId", "date");

-- CreateIndex
CREATE INDEX "DailyWageEntry_projectId_date_idx" ON "DailyWageEntry"("projectId", "date");

-- CreateIndex
CREATE INDEX "DailyWageEntry_date_idx" ON "DailyWageEntry"("date");

-- CreateIndex
CREATE UNIQUE INDEX "WageRecord_dailyWageEntryId_key" ON "WageRecord"("dailyWageEntryId");

-- CreateIndex
CREATE INDEX "WageRecord_employeeId_date_idx" ON "WageRecord"("employeeId", "date");

-- CreateIndex
CREATE INDEX "WageRecord_type_idx" ON "WageRecord"("type");

-- CreateIndex
CREATE INDEX "WageRecord_date_idx" ON "WageRecord"("date");

-- AddForeignKey
ALTER TABLE "EmployeeWageProfile" ADD CONSTRAINT "EmployeeWageProfile_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWageEntry" ADD CONSTRAINT "DailyWageEntry_wageProfileId_fkey" FOREIGN KEY ("wageProfileId") REFERENCES "EmployeeWageProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWageEntry" ADD CONSTRAINT "DailyWageEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWageEntry" ADD CONSTRAINT "DailyWageEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWageEntry" ADD CONSTRAINT "DailyWageEntry_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WageRecord" ADD CONSTRAINT "WageRecord_wageProfileId_fkey" FOREIGN KEY ("wageProfileId") REFERENCES "EmployeeWageProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WageRecord" ADD CONSTRAINT "WageRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WageRecord" ADD CONSTRAINT "WageRecord_dailyWageEntryId_fkey" FOREIGN KEY ("dailyWageEntryId") REFERENCES "DailyWageEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WageRecord" ADD CONSTRAINT "WageRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WageRecord" ADD CONSTRAINT "WageRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
