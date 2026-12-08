CREATE TABLE "Expense" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "date" DATETIME NOT NULL,
  "paymentMethod" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "Expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Expense_date_category_idx" ON "Expense"("date", "category");
CREATE INDEX "Expense_createdAt_idx" ON "Expense"("createdAt");
