-- AlterTable
ALTER TABLE "CashMovement" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "creditPaymentId" TEXT,
ADD COLUMN     "methodCode" TEXT NOT NULL DEFAULT '01';

-- AlterTable
ALTER TABLE "CashRegisterSession" ADD COLUMN     "branchCode" TEXT NOT NULL DEFAULT '001',
ADD COLUMN     "closedByUserId" TEXT,
ADD COLUMN     "registerLabel" TEXT NOT NULL DEFAULT 'Caja Principal';

-- AlterTable
ALTER TABLE "CreditPayment" ADD COLUMN     "paymentKind" TEXT NOT NULL DEFAULT 'PARTIAL',
ADD COLUMN     "sessionId" TEXT;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "creditEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "creditSuspendedReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "maxBalance" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "InventoryMovement" ADD COLUMN     "customerId" TEXT,
ADD COLUMN     "referenceId" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "referenceType" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_creditPaymentId_key" ON "CashMovement"("creditPaymentId");

-- CreateIndex
CREATE INDEX "CashMovement_tenantId_category_idx" ON "CashMovement"("tenantId", "category");

-- CreateIndex
CREATE INDEX "CashRegisterSession_tenantId_openedAt_idx" ON "CashRegisterSession"("tenantId", "openedAt");

-- CreateIndex
CREATE INDEX "CreditPayment_tenantId_sessionId_idx" ON "CreditPayment"("tenantId", "sessionId");

-- CreateIndex
CREATE INDEX "InventoryMovement_tenantId_type_createdAt_idx" ON "InventoryMovement"("tenantId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryMovement_tenantId_customerId_idx" ON "InventoryMovement"("tenantId", "customerId");

-- AddForeignKey
ALTER TABLE "CashRegisterSession" ADD CONSTRAINT "CashRegisterSession_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_creditPaymentId_fkey" FOREIGN KEY ("creditPaymentId") REFERENCES "CreditPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditPayment" ADD CONSTRAINT "CreditPayment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CashRegisterSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

