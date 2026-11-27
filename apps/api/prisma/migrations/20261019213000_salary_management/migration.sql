-- CreateEnum
CREATE TYPE "SalaryRecordType" AS ENUM ('HIRED', 'SALARY_UPDATE', 'PAYROLL', 'TURNOVER', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "EmployeeSalaryProfile" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "baseMonthlySalary" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "openingBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "salaryDay" INTEGER NOT NULL DEFAULT 1,
    "paymentMethod" VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
    "bankName" VARCHAR(120),
    "ifscCode" VARCHAR(20),
    "accountNumber" VARCHAR(50),
    "uan" VARCHAR(30),
    "pfNumber" VARCHAR(30),
    "esicNumber" VARCHAR(30),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeSalaryProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryRecord" (
    "id" UUID NOT NULL,
    "salaryProfileId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "SalaryRecordType" NOT NULL,
    "salary" DECIMAL(12,2),
    "amount" DECIMAL(12,2),
    "remarks" TEXT,
    "payrollRecordId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,

    CONSTRAINT "SalaryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollRecord" (
    "id" UUID NOT NULL,
    "salaryProfileId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "periodDate" DATE NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "totalDaysInMonth" INTEGER NOT NULL,
    "fullDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "halfDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "offDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "paidLeave" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "paidDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "unpaidDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "dailyWage" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossWages" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "overtime" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "penalties" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "extras" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grossEarnings" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "loanAdvanceDeduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "arrears" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "toPay" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paymentMethod" VARCHAR(50),
    "bankName" VARCHAR(120),
    "ifscCode" VARCHAR(20),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryPayment" (
    "id" UUID NOT NULL,
    "salaryProfileId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "paymentDate" DATE NOT NULL,
    "amountPaid" DECIMAL(12,2) NOT NULL,
    "paymentMode" VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
    "referenceNumber" VARCHAR(100),
    "remarks" TEXT,
    "expenseId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,

    CONSTRAINT "SalaryPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeSalaryProfile_employeeId_key" ON "EmployeeSalaryProfile"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeSalaryProfile_employeeId_idx" ON "EmployeeSalaryProfile"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryRecord_payrollRecordId_key" ON "SalaryRecord"("payrollRecordId");

-- CreateIndex
CREATE INDEX "SalaryRecord_employeeId_date_idx" ON "SalaryRecord"("employeeId", "date");

-- CreateIndex
CREATE INDEX "SalaryRecord_type_idx" ON "SalaryRecord"("type");

-- CreateIndex
CREATE INDEX "PayrollRecord_year_month_idx" ON "PayrollRecord"("year", "month");

-- CreateIndex
CREATE INDEX "PayrollRecord_employeeId_idx" ON "PayrollRecord"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRecord_employeeId_year_month_key" ON "PayrollRecord"("employeeId", "year", "month");

-- CreateIndex
CREATE INDEX "SalaryPayment_employeeId_paymentDate_idx" ON "SalaryPayment"("employeeId", "paymentDate");

-- CreateIndex
CREATE INDEX "SalaryPayment_paymentDate_idx" ON "SalaryPayment"("paymentDate");

-- AddForeignKey
ALTER TABLE "EmployeeSalaryProfile" ADD CONSTRAINT "EmployeeSalaryProfile_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRecord" ADD CONSTRAINT "SalaryRecord_salaryProfileId_fkey" FOREIGN KEY ("salaryProfileId") REFERENCES "EmployeeSalaryProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRecord" ADD CONSTRAINT "SalaryRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRecord" ADD CONSTRAINT "SalaryRecord_payrollRecordId_fkey" FOREIGN KEY ("payrollRecordId") REFERENCES "PayrollRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRecord" ADD CONSTRAINT "SalaryRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRecord" ADD CONSTRAINT "PayrollRecord_salaryProfileId_fkey" FOREIGN KEY ("salaryProfileId") REFERENCES "EmployeeSalaryProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRecord" ADD CONSTRAINT "PayrollRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRecord" ADD CONSTRAINT "PayrollRecord_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_salaryProfileId_fkey" FOREIGN KEY ("salaryProfileId") REFERENCES "EmployeeSalaryProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
