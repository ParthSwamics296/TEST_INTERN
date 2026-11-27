-- AlterTable
ALTER TABLE "CustomFieldOption" ADD COLUMN IF NOT EXISTS "expenseType" VARCHAR(50);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CustomFieldOption_category_expenseType_idx" ON "CustomFieldOption"("category", "expenseType");

