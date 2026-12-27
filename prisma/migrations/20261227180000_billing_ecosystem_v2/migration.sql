-- Billing Ecosystem v2 (Additive & Backwards-Compatible Migration)

-- AlterTable: Subscription
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "autoRenew" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "pendingPlanCode" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingBillingCycle" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingChangeEffectiveAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "creditBalanceCrc" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Backfill currentPeriodStart conservatively from createdAt
UPDATE "Subscription"
SET "currentPeriodStart" = "createdAt"
WHERE "currentPeriodStart" > "currentPeriodEnd";

-- AlterTable: SubscriptionPayment
ALTER TABLE "SubscriptionPayment"
  ADD COLUMN IF NOT EXISTS "transactionId" TEXT,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "requestId" TEXT,
  ADD COLUMN IF NOT EXISTS "concept" TEXT NOT NULL DEFAULT 'Renovación de suscripción',
  ADD COLUMN IF NOT EXISTS "periodStart" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "periodEnd" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "subtotalCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discountCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "taxCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "creditAppliedCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'CRC',
  ADD COLUMN IF NOT EXISTS "documentType" TEXT NOT NULL DEFAULT 'PAYMENT_RECEIPT',
  ADD COLUMN IF NOT EXISTS "documentNumber" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "ipAddress" TEXT NOT NULL DEFAULT '';

UPDATE "SubscriptionPayment"
SET "subtotalCrc" = "amountCrc"
WHERE "subtotalCrc" = 0 AND "amountCrc" > 0;

UPDATE "SubscriptionPayment"
SET "transactionId" = 'TXN-' || UPPER(SUBSTRING("id" FROM 1 FOR 12))
WHERE "transactionId" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPayment_transactionId_key" ON "SubscriptionPayment"("transactionId");
CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPayment_idempotencyKey_key" ON "SubscriptionPayment"("idempotencyKey");

-- AlterTable: PlatformSetting
ALTER TABLE "PlatformSetting"
  ADD COLUMN IF NOT EXISTS "billingPolicyJson" TEXT NOT NULL DEFAULT '{}';

-- CreateTable: TenantPaymentMethod
CREATE TABLE IF NOT EXISTS "TenantPaymentMethod" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "holderName" TEXT NOT NULL DEFAULT '',
  "accountMask" TEXT NOT NULL DEFAULT '',
  "brand" TEXT NOT NULL DEFAULT '',
  "last4" TEXT NOT NULL DEFAULT '',
  "tokenRef" TEXT NOT NULL DEFAULT '',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "supportsAutoRenew" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TenantPaymentMethod_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TenantPaymentMethod_tenantId_isActive_idx" ON "TenantPaymentMethod"("tenantId", "isActive");

-- CreateTable: BillingPaymentRequest
CREATE TABLE IF NOT EXISTS "BillingPaymentRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "requestType" TEXT NOT NULL DEFAULT 'RENEWAL',
  "planCode" TEXT NOT NULL,
  "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
  "paymentMethodId" TEXT,
  "provider" TEXT NOT NULL DEFAULT 'SINPE_MANUAL',
  "reference" TEXT NOT NULL DEFAULT '',
  "receiptNote" TEXT NOT NULL DEFAULT '',
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "subtotalCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discountCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "taxCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "creditAppliedCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalDueCrc" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'CRC',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "rejectionReason" TEXT NOT NULL DEFAULT '',
  "reviewedByUserId" TEXT,
  "reviewedByName" TEXT NOT NULL DEFAULT '',
  "reviewedAt" TIMESTAMP(3),
  "paymentId" TEXT,
  "ipAddress" TEXT NOT NULL DEFAULT '',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingPaymentRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BillingPaymentRequest_idempotencyKey_key" ON "BillingPaymentRequest"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "BillingPaymentRequest_tenantId_createdAt_idx" ON "BillingPaymentRequest"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "BillingPaymentRequest_status_createdAt_idx" ON "BillingPaymentRequest"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "BillingPaymentRequest_provider_reference_idx" ON "BillingPaymentRequest"("provider", "reference");

-- CreateTable: TenantCreditLedger
CREATE TABLE IF NOT EXISTS "TenantCreditLedger" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "documentType" TEXT NOT NULL DEFAULT 'COMMERCIAL_CREDIT',
  "amountCrc" DOUBLE PRECISION NOT NULL,
  "balanceAfterCrc" DOUBLE PRECISION NOT NULL,
  "description" TEXT NOT NULL,
  "relatedRequestId" TEXT,
  "relatedPaymentId" TEXT,
  "expiresAt" TIMESTAMP(3),
  "createdByUserId" TEXT,
  "createdByName" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TenantCreditLedger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TenantCreditLedger_operationId_key" ON "TenantCreditLedger"("operationId");
CREATE INDEX IF NOT EXISTS "TenantCreditLedger_tenantId_createdAt_idx" ON "TenantCreditLedger"("tenantId", "createdAt");

-- CreateTable: BillingNotification
CREATE TABLE IF NOT EXISTS "BillingNotification" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "dedupeKey" TEXT,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "actionHref" TEXT NOT NULL DEFAULT '/app/pagos',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BillingNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BillingNotification_dedupeKey_key" ON "BillingNotification"("dedupeKey");
CREATE INDEX IF NOT EXISTS "BillingNotification_tenantId_isRead_createdAt_idx" ON "BillingNotification"("tenantId", "isRead", "createdAt");

-- CreateTable: WebhookEventLog
CREATE TABLE IF NOT EXISTS "WebhookEventLog" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "tenantId" TEXT,
  "payloadHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "errorMessage" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebhookEventLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WebhookEventLog_eventId_key" ON "WebhookEventLog"("eventId");
CREATE INDEX IF NOT EXISTS "WebhookEventLog_provider_createdAt_idx" ON "WebhookEventLog"("provider", "createdAt");

-- AddForeignKeys (idempotent)
DO $$ BEGIN
  ALTER TABLE "TenantPaymentMethod" ADD CONSTRAINT "TenantPaymentMethod_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BillingPaymentRequest" ADD CONSTRAINT "BillingPaymentRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BillingPaymentRequest" ADD CONSTRAINT "BillingPaymentRequest_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "TenantPaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TenantCreditLedger" ADD CONSTRAINT "TenantCreditLedger_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BillingNotification" ADD CONSTRAINT "BillingNotification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
