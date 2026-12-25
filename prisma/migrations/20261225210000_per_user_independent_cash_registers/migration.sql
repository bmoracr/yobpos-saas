-- AlterTable
ALTER TABLE "CashRegisterSession" ADD COLUMN     "openedByUserId" TEXT;

-- CreateIndex
CREATE INDEX "CashRegisterSession_tenantId_userId_status_idx" ON "CashRegisterSession"("tenantId", "userId", "status");

-- AddForeignKey
ALTER TABLE "CashRegisterSession" ADD CONSTRAINT "CashRegisterSession_openedByUserId_fkey" FOREIGN KEY ("openedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill openedByUserId on existing shifts
UPDATE "CashRegisterSession" SET "openedByUserId" = "userId" WHERE "openedByUserId" IS NULL;

-- Guarantee at most 1 OPEN shift per (tenantId, userId) while allowing unlimited concurrent shifts across users
CREATE UNIQUE INDEX "CashRegisterSession_one_open_per_user_idx"
ON "CashRegisterSession" ("tenantId", "userId")
WHERE "status" = 'OPEN';
