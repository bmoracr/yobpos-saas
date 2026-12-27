-- Super Admin Control Center (Additive & Backwards-Compatible Migration)

-- AlterTable: Tenant
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "operationalStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "suspendedReason" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastActivityAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "branchesCount" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "featureOverridesJson" TEXT NOT NULL DEFAULT '{}';

-- AlterTable: Subscription
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "financialStatus" TEXT NOT NULL DEFAULT 'TRIAL',
  ADD COLUMN IF NOT EXISTS "gracePeriodEndsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelReason" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "maxBranches" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "maxStorageMb" INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "promoCode" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "discountPct" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable: User
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "platformRole" TEXT;

-- Backfill existing records cleanly (idempotent)
UPDATE "Subscription"
SET "financialStatus" = CASE
  WHEN "status" = 'ACTIVE' THEN 'UP_TO_DATE'
  WHEN "status" = 'TRIAL' THEN 'TRIAL'
  WHEN "status" = 'PAST_DUE' THEN 'OVERDUE'
  WHEN "status" = 'CANCELLED' THEN 'CANCELLED'
  ELSE 'TRIAL'
END
WHERE "financialStatus" = 'TRIAL' AND "status" <> 'TRIAL';

UPDATE "Tenant" t
SET "operationalStatus" = 'TRIAL'
FROM "Subscription" s
WHERE s."tenantId" = t."id"
  AND s."status" = 'TRIAL'
  AND t."operationalStatus" = 'ACTIVE';

UPDATE "User"
SET "platformRole" = 'PLATFORM_OWNER'
WHERE "role" = 'SUPER_ADMIN'
  AND "platformRole" IS NULL;

-- CreateTable: PlatformAuditLog
CREATE TABLE IF NOT EXISTS "PlatformAuditLog" (
  "id" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "actorName" TEXT NOT NULL DEFAULT '',
  "actorRole" TEXT NOT NULL DEFAULT '',
  "action" TEXT NOT NULL,
  "module" TEXT NOT NULL DEFAULT 'platform',
  "targetTenantId" TEXT,
  "targetTenantName" TEXT NOT NULL DEFAULT '',
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL DEFAULT '',
  "summary" TEXT NOT NULL,
  "beforeJson" TEXT NOT NULL DEFAULT '',
  "afterJson" TEXT NOT NULL DEFAULT '',
  "result" TEXT NOT NULL DEFAULT 'SUCCESS',
  "severity" TEXT NOT NULL DEFAULT 'INFO',
  "ipAddress" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAuditLog_operationId_key" ON "PlatformAuditLog"("operationId");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_createdAt_idx" ON "PlatformAuditLog"("createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_targetTenantId_createdAt_idx" ON "PlatformAuditLog"("targetTenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_action_createdAt_idx" ON "PlatformAuditLog"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "PlatformAuditLog_actorUserId_createdAt_idx" ON "PlatformAuditLog"("actorUserId", "createdAt");

-- CreateTable: SubscriptionPlan
CREATE TABLE IF NOT EXISTS "SubscriptionPlan" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL DEFAULT '',
  "monthlyPriceCrc" DOUBLE PRECISION NOT NULL,
  "annualPriceCrc" DOUBLE PRECISION NOT NULL,
  "maxUsers" INTEGER NOT NULL DEFAULT 2,
  "maxProducts" INTEGER NOT NULL DEFAULT 500,
  "maxBranches" INTEGER NOT NULL DEFAULT 1,
  "maxStorageMb" INTEGER NOT NULL DEFAULT 100,
  "trialDays" INTEGER NOT NULL DEFAULT 14,
  "graceDays" INTEGER NOT NULL DEFAULT 5,
  "promoLabel" TEXT NOT NULL DEFAULT '',
  "promoDiscountPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "featuresJson" TEXT NOT NULL DEFAULT '[]',
  "isHighlight" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPlan_code_key" ON "SubscriptionPlan"("code");

-- CreateTable: PlanChangeHistory
CREATE TABLE IF NOT EXISTS "PlanChangeHistory" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "fromPlanCode" TEXT NOT NULL,
  "toPlanCode" TEXT NOT NULL,
  "fromPriceCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "toPriceCrc" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
  "changedByUserId" TEXT,
  "changedByName" TEXT NOT NULL DEFAULT '',
  "reason" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlanChangeHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PlanChangeHistory_tenantId_createdAt_idx" ON "PlanChangeHistory"("tenantId", "createdAt");

-- CreateTable: SubscriptionPayment
CREATE TABLE IF NOT EXISTS "SubscriptionPayment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL DEFAULT '',
  "planCode" TEXT NOT NULL,
  "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
  "amountCrc" DOUBLE PRECISION NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'SINPE_MANUAL',
  "reference" TEXT NOT NULL DEFAULT '',
  "receiptNote" TEXT NOT NULL DEFAULT '',
  "receiptUrl" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "dueDate" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "verifiedByUserId" TEXT,
  "verifiedByName" TEXT NOT NULL DEFAULT '',
  "rejectionReason" TEXT NOT NULL DEFAULT '',
  "graceDaysGranted" INTEGER NOT NULL DEFAULT 0,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SubscriptionPayment_tenantId_createdAt_idx" ON "SubscriptionPayment"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "SubscriptionPayment_status_dueDate_idx" ON "SubscriptionPayment"("status", "dueDate");

-- CreateTable: SupportSession
CREATE TABLE IF NOT EXISTS "SupportSession" (
  "id" TEXT NOT NULL,
  "adminUserId" TEXT NOT NULL,
  "adminName" TEXT NOT NULL,
  "targetTenantId" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'READ_ONLY',
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "actionsCount" INTEGER NOT NULL DEFAULT 0,
  "lastPath" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SupportSession_adminUserId_status_idx" ON "SupportSession"("adminUserId", "status");
CREATE INDEX IF NOT EXISTS "SupportSession_targetTenantId_createdAt_idx" ON "SupportSession"("targetTenantId", "createdAt");

-- CreateTable: TenantBackup
CREATE TABLE IF NOT EXISTS "TenantBackup" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "createdByName" TEXT NOT NULL DEFAULT '',
  "backupType" TEXT NOT NULL DEFAULT 'MANUAL',
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "sizeBytes" INTEGER NOT NULL DEFAULT 0,
  "sha256Checksum" TEXT NOT NULL,
  "recordCountsJson" TEXT NOT NULL DEFAULT '{}',
  "snapshotJson" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TenantBackup_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TenantBackup_tenantId_createdAt_idx" ON "TenantBackup"("tenantId", "createdAt");

-- CreateTable: PlatformSetting
CREATE TABLE IF NOT EXISTS "PlatformSetting" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "defaultGraceDays" INTEGER NOT NULL DEFAULT 5,
  "defaultTrialDays" INTEGER NOT NULL DEFAULT 14,
  "autoSuspendOverdue" BOOLEAN NOT NULL DEFAULT true,
  "maintenanceEnabled" BOOLEAN NOT NULL DEFAULT false,
  "maintenanceMessage" TEXT NOT NULL DEFAULT '',
  "maintenanceStartsAt" TIMESTAMP(3),
  "maintenanceEndsAt" TIMESTAMP(3),
  "globalFeaturesJson" TEXT NOT NULL DEFAULT '{}',
  "securityPolicyJson" TEXT NOT NULL DEFAULT '{}',
  "backupPolicyJson" TEXT NOT NULL DEFAULT '{}',
  "platformVersion" TEXT NOT NULL DEFAULT '2.0.0',
  "updatedByName" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable: PlatformAnnouncement
CREATE TABLE IF NOT EXISTS "PlatformAnnouncement" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "severity" TEXT NOT NULL DEFAULT 'INFO',
  "targetTenantId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsAt" TIMESTAMP(3),
  "createdByName" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PlatformAnnouncement_isActive_startsAt_idx" ON "PlatformAnnouncement"("isActive", "startsAt");

-- AddForeignKeys (idempotent)
DO $$ BEGIN
  ALTER TABLE "PlatformAuditLog" ADD CONSTRAINT "PlatformAuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PlatformAuditLog" ADD CONSTRAINT "PlatformAuditLog_targetTenantId_fkey" FOREIGN KEY ("targetTenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PlanChangeHistory" ADD CONSTRAINT "PlanChangeHistory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SupportSession" ADD CONSTRAINT "SupportSession_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "SupportSession" ADD CONSTRAINT "SupportSession_targetTenantId_fkey" FOREIGN KEY ("targetTenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TenantBackup" ADD CONSTRAINT "TenantBackup_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PlatformAnnouncement" ADD CONSTRAINT "PlatformAnnouncement_targetTenantId_fkey" FOREIGN KEY ("targetTenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
