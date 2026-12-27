import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "../src/lib/platform-audit";
import {
  canPlatformRole,
  deriveDisplayStatus,
  getBlockedLoginMessage,
  isTenantOperationallyBlocked,
} from "../src/lib/platform-rbac";

async function main() {
  console.log("=== YOB.POS Super Admin Fase 1 Verification ===");

  // 1. RBAC Matrix Verification
  assert.equal(canPlatformRole("PLATFORM_OWNER", "ADMINS_MANAGE"), true);
  assert.equal(canPlatformRole("PLATFORM_OWNER", "DATABASE_DESTRUCTIVE"), true);
  assert.equal(canPlatformRole("GENERAL_ADMIN", "TENANTS_LIFECYCLE"), true);
  assert.equal(canPlatformRole("GENERAL_ADMIN", "ADMINS_MANAGE"), false);
  assert.equal(canPlatformRole("GENERAL_ADMIN", "DATABASE_DESTRUCTIVE"), false);
  assert.equal(canPlatformRole("FINANCE_ADMIN", "FINANCE_MANAGE"), true);
  assert.equal(canPlatformRole("FINANCE_ADMIN", "TENANTS_LIFECYCLE"), false);
  assert.equal(canPlatformRole("TECH_SUPPORT", "SUPPORT_WRITE"), true);
  assert.equal(canPlatformRole("TECH_SUPPORT", "FINANCE_MANAGE"), false);
  assert.equal(canPlatformRole("AUDITOR", "AUDIT_GLOBAL_VIEW"), true);
  assert.equal(canPlatformRole("AUDITOR", "TENANTS_MANAGE"), false);
  console.log("✔ RBAC matrix verified for all 5 platform roles");

  // 2. Ensure platform defaults (idempotent)
  await ensurePlatformDefaults();
  const setting = await prisma.platformSetting.findUnique({ where: { id: "global" } });
  assert.ok(setting, "PlatformSetting global must exist");
  assert.equal(setting.defaultGraceDays, 5);
  const plansCount = await prisma.subscriptionPlan.count();
  assert.ok(plansCount >= 3, "At least 3 default SubscriptionPlans must exist");
  console.log(`✔ Platform defaults verified (${plansCount} plans, grace=${setting.defaultGraceDays}d)`);

  // Snapshot existing tenants count to verify isolation
  const initialTenants = await prisma.tenant.findMany({
    select: { id: true, operationalStatus: true },
  });
  const initialMap = new Map(initialTenants.map((t) => [t.id, t.operationalStatus]));

  let testTenantId: string | null = null;
  const createdOpIds: string[] = [];

  try {
    // 3. Create isolated test tenant
    const suffix = Date.now();
    const ownerHash = await hashPassword("TempPass123!");
    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: `Test Comercio Fase1 ${suffix}`,
          legalName: `Test Comercio Fase1 ${suffix} S.A.`,
          businessType: "PULPERIA",
          taxId: "3-101-999999",
          email: `fase1-test-${suffix}@example.com`,
          operationalStatus: "TRIAL",
        },
      });
      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planCode: "EMPRENDEDOR",
          status: "TRIAL",
          financialStatus: "TRIAL",
          priceCrc: 12000,
          billingCycle: "MONTHLY",
          trialEndsAt: new Date(Date.now() + 14 * 86400000),
          currentPeriodEnd: new Date(Date.now() + 14 * 86400000),
          maxUsers: 2,
          maxProducts: 500,
        },
      });
      await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: "Propietario Test",
          email: `owner-fase1-${suffix}@example.com`,
          passwordHash: ownerHash,
          role: "OWNER",
          isActive: true,
        },
      });
      return { tenant, subscription };
    });
    testTenantId = created.tenant.id;
    console.log(`✔ Created isolated test tenant ${testTenantId}`);

    // 4. Verify operational vs financial independence:
    // Suspend operationally while keeping financialStatus = UP_TO_DATE
    await prisma.subscription.update({
      where: { tenantId: testTenantId },
      data: { financialStatus: "UP_TO_DATE", status: "ACTIVE" },
    });
    await prisma.tenant.update({
      where: { id: testTenantId },
      data: {
        operationalStatus: "SUSPENDED",
        suspendedAt: new Date(),
        suspendedReason: "Prueba de aislamiento",
      },
    });
    const suspendedTenant = await prisma.tenant.findUnique({
      where: { id: testTenantId },
      include: { subscription: true },
    });
    assert.equal(suspendedTenant?.operationalStatus, "SUSPENDED");
    assert.equal(suspendedTenant?.subscription?.financialStatus, "UP_TO_DATE");
    assert.equal(isTenantOperationallyBlocked(suspendedTenant?.operationalStatus), true);
    assert.match(
      getBlockedLoginMessage(
        suspendedTenant!.operationalStatus,
        suspendedTenant!.suspendedReason
      ),
      /Prueba de aislamiento/
    );
    assert.equal(
      deriveDisplayStatus(
        suspendedTenant!.operationalStatus,
        suspendedTenant!.subscription!.financialStatus
      ),
      "SUSPENDED"
    );
    console.log("✔ Operational vs financial status independence + block message verified");

    // 5. Grant grace period & change plan with history
    const graceEnds = new Date(Date.now() + 5 * 86400000);
    await prisma.subscription.update({
      where: { tenantId: testTenantId },
      data: {
        planCode: "PROFESIONAL",
        priceCrc: 22000,
        financialStatus: "GRACE_PERIOD",
        gracePeriodEndsAt: graceEnds,
      },
    });
    await prisma.planChangeHistory.create({
      data: {
        tenantId: testTenantId,
        fromPlanCode: "EMPRENDEDOR",
        toPlanCode: "PROFESIONAL",
        fromPriceCrc: 12000,
        toPriceCrc: 22000,
        billingCycle: "MONTHLY",
        changedByName: "Verify Script",
        reason: "Prueba Fase 1",
      },
    });
    const histCount = await prisma.planChangeHistory.count({
      where: { tenantId: testTenantId },
    });
    assert.equal(histCount, 1);
    console.log("✔ Grace period and PlanChangeHistory verified");

    // 6. Verify immutable PlatformAuditLog recording
    const opId = await recordPlatformAudit({
      actorName: "Verify Script",
      actorRole: "PLATFORM_OWNER",
      action: "TENANT_SUSPENDED",
      module: "tenants",
      targetTenantId: testTenantId,
      targetTenantName: created.tenant.name,
      entityType: "Tenant",
      entityId: testTenantId,
      summary: "Prueba automatizada Fase 1",
      before: { operationalStatus: "TRIAL" },
      after: { operationalStatus: "SUSPENDED" },
      severity: "CRITICAL",
    });
    createdOpIds.push(opId);

    const storedLog = await prisma.platformAuditLog.findUnique({
      where: { operationId: opId },
    });
    assert.ok(storedLog, "PlatformAuditLog entry must exist");
    assert.equal(storedLog.beforeJson, JSON.stringify({ operationalStatus: "TRIAL" }));
    assert.equal(storedLog.afterJson, JSON.stringify({ operationalStatus: "SUSPENDED" }));
    console.log(`✔ PlatformAuditLog verified (${opId})`);

    // 7. Verify zero side effects on all pre-existing tenants
    const afterTenants = await prisma.tenant.findMany({
      where: { id: { in: Array.from(initialMap.keys()) } },
      select: { id: true, operationalStatus: true },
    });
    for (const row of afterTenants) {
      assert.equal(
        row.operationalStatus,
        initialMap.get(row.id),
        `Existing tenant ${row.id} status must remain unchanged`
      );
    }
    console.log(`✔ Tenant isolation verified across ${afterTenants.length} existing tenants`);
  } finally {
    // Cleanup ONLY our test records
    if (createdOpIds.length > 0) {
      await prisma.platformAuditLog.deleteMany({
        where: { operationId: { in: createdOpIds } },
      });
    }
    if (testTenantId) {
      await prisma.tenant.delete({ where: { id: testTenantId } });
    }
    await prisma.$disconnect();
    console.log("✔ Test cleanup completed (existing data untouched)");
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
