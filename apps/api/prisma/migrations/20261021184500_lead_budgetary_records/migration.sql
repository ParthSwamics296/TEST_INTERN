-- CreateTable
CREATE TABLE "LeadBudgetary" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "budgetaryId" VARCHAR(50) NOT NULL,
    "serviceTo" VARCHAR(255) NOT NULL,
    "category" VARCHAR(120) NOT NULL,
    "budgetaryDate" VARCHAR(50) NOT NULL,
    "fileId" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "formData" JSONB NOT NULL,
    "calculation" JSONB NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdByAccountId" UUID,
    "archivedAt" TIMESTAMP(3),
    "archivedByAccountId" UUID,

    CONSTRAINT "LeadBudgetary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadBudgetary_leadId_status_createdAt_idx" ON "LeadBudgetary"("leadId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "LeadBudgetary_budgetaryId_idx" ON "LeadBudgetary"("budgetaryId");

-- CreateIndex
CREATE INDEX "LeadBudgetary_createdAt_idx" ON "LeadBudgetary"("createdAt");

-- AddForeignKey
ALTER TABLE "LeadBudgetary" ADD CONSTRAINT "LeadBudgetary_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadBudgetary" ADD CONSTRAINT "LeadBudgetary_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "LeadFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadBudgetary" ADD CONSTRAINT "LeadBudgetary_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadBudgetary" ADD CONSTRAINT "LeadBudgetary_archivedByAccountId_fkey" FOREIGN KEY ("archivedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
