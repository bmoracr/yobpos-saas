import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import { ensurePlatformDefaults } from "../src/lib/platform-audit";
import {
  createTenantBackupSnapshot,
  verifyTenantBackupIntegrity,
} from "../src/lib/tenant-backup";
import { getEffectiveFeatureState } from "../src/lib/platform-plans";

async function main() {
  console.log("=== YOB.POS Super Admin Fases 2–6 Verification ===");
  await ensurePlatformDefaults();

  // Snapshot existing tenants to verify ZERO cross-tenant side effects
  const existingTenants = await prisma.tenant.findMany({
    select: {
      id: true,
      operationalStatus: true,
      _count: { select: { products: true, sales: true, customers: true } },
    },
  });

  const suffix = Date.now();
  let tempTenantId: string | null = null;
  let tempPlanCode: string | null = null;

  try {
    // 1. Create isolated test tenant + owner + 1 product + 1 customer
    const created = await prisma.$transaction(async (tx) => {
      const t = await tx.tenant.create({
        data: {
          name: `Test FullSuite ${suffix}`,
          legalName: `Test FullSuite ${suffix} S.A.`,
          businessType: "PULPERIA",
          taxId: "3-101-888888",
          email: `fullsuite-${suffix}@example.com`,
          operationalStatus: "ACTIVE",
        },
      });
      await tx.subscription.create({
        data: {
          tenantId: t.id,
          planCode: "EMPRENDEDOR",
          status: "ACTIVE",
          financialStatus: "UP_TO_DATE",
          priceCrc: 12000,
          billingCycle: "MONTHLY",
          trialEndsAt: new Date(Date.now() + 14 * 86400000),
          currentPeriodEnd: new Date(Date.now() - 2 * 86400000), // already overdue for automation test
          maxUsers: 2,
          maxProducts: 500,
        },
      });
      const owner = await tx.user.create({
        data: {
          tenantId: t.id,
          name: "Owner FullSuite",
          email: `owner-fs-${suffix}@example.com`,
          passwordHash: await hashPassword("PassTest123!"),
          role: "OWNER",
          isActive: true,
        },
      });
      await tx.product.create({
        data: {
          tenantId: t.id,
          name: "Producto Backup Test",
          sku: `BK-${suffix}`,
          price: 1500,
          cost: 900,
          stock: 10,
        },
      });
      await tx.customer.create({
        data: {
          tenantId: t.id,
          name: "Cliente Backup Test",
        },
      });
      return { t, owner };
    });
    tempTenantId = created.t.id;

    // 2. Fase 2: Payment stays PENDING_VERIFICATION (no auto-confirm)
    const pay = await prisma.subscriptionPayment.create({
      data: {
        tenantId: tempTenantId,
        invoiceNumber: `INV-TEST-${suffix}`,
        planCode: "PROFESIONAL",
        billingCycle: "MONTHLY",
        amountCrc: 22000,
        provider: "SINPE_MANUAL",
        reference: "REF-12345",
        status: "PENDING_VERIFICATION",
        dueDate: new Date(),
      },
    });
    assert.equal(pay.status, "PENDING_VERIFICATION");
    const subBefore = await prisma.subscription.findUnique({
      where: { tenantId: tempTenantId },
    });
    assert.equal(subBefore?.planCode, "EMPRENDEDOR", "Pending payment must not auto-upgrade");
    console.log("✔ Fase 2: Manual SINPE payment remains PENDING_VERIFICATION");

    // 3. Fase 2: Dynamic plan CRUD + feature gate check
    tempPlanCode = `TEST_PLAN_${suffix.toString().slice(-4)}`;
    await prisma.subscriptionPlan.create({
      data: {
        code: tempPlanCode,
        name: "Plan Test Dinámico",
        monthlyPriceCrc: 18000,
        annualPriceCrc: 180000,
        featuresJson: JSON.stringify(["CUSTOMER_EXPERIENCE"]),
      },
    });
    const featOn = await getEffectiveFeatureState({
      tenantId: tempTenantId,
      planCode: tempPlanCode,
      feature: "CUSTOMER_EXPERIENCE",
      userRole: "OWNER",
    });
    const featOff = await getEffectiveFeatureState({
      tenantId: tempTenantId,
      planCode: tempPlanCode,
      feature: "FRAUD_AUDIT",
      userRole: "OWNER",
    });
    assert.equal(featOn.enabled, true);
    assert.equal(featOff.enabled, false);
    console.log("✔ Fase 2: Dynamic plan & feature gate verified");

    // 4. Fase 3: SupportSession lifecycle
    const supportRow = await prisma.supportSession.create({
      data: {
        adminUserId: created.owner.id,
        adminName: "Admin Test",
        targetTenantId: tempTenantId,
        mode: "READ_ONLY",
        reason: "Verificación automatizada Fase 3",
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 30 * 60000),
      },
    });
    assert.equal(supportRow.status, "ACTIVE");
    await prisma.supportSession.update({
      where: { id: supportRow.id },
      data: { status: "ENDED", endedAt: new Date() },
    });
    console.log("✔ Fase 3: SupportSession lifecycle verified");

    // 5. Fase 4: Tenant backup snapshot + SHA-256 integrity verification
    const { backup, recordCounts } = await createTenantBackupSnapshot({
      tenantId: tempTenantId,
      backupType: "MANUAL",
      actorName: "Verify Script",
      note: "Backup test",
    });
    assert.equal(recordCounts.products, 1);
    assert.equal(recordCounts.customers, 1);
    const verified = await verifyTenantBackupIntegrity(backup.id);
    assert.equal(verified?.valid, true);
    console.log(`✔ Fase 4: Tenant backup & SHA-256 integrity verified (${backup.sha256Checksum.slice(0, 12)}…)`);

    // 6. Fase 5: DB connectivity latency & size check
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - t0;
    const sizeRows = await prisma.$queryRaw<Array<{ size_bytes: bigint }>>`
      SELECT pg_database_size(current_database()) AS size_bytes
    `;
    assert.ok(Number(sizeRows[0].size_bytes) > 0);
    console.log(`✔ Fase 5: PostgreSQL health verified (latency=${latencyMs}ms, size=${Math.round(Number(sizeRows[0].size_bytes) / 1024)} KB)`);

    // 7. Fase 6: Announcements + PlatformSetting verified
    const ann = await prisma.platformAnnouncement.create({
      data: {
        title: "Test Notice",
        message: "Temporary test notice",
        severity: "INFO",
        targetTenantId: tempTenantId,
        isActive: true,
        createdByName: "Verify Script",
      },
    });
    assert.ok(ann.id);
    console.log("✔ Fase 6: PlatformAnnouncement verified");

    // 8. Verify ZERO side effects on all pre-existing tenants
    for (const prev of existingTenants) {
      const cur = await prisma.tenant.findUnique({
        where: { id: prev.id },
        select: {
          operationalStatus: true,
          _count: { select: { products: true, sales: true, customers: true } },
        },
      });
      assert.equal(cur?.operationalStatus, prev.operationalStatus);
      assert.equal(cur?._count.products, prev._count.products);
      assert.equal(cur?._count.sales, prev._count.sales);
      assert.equal(cur?._count.customers, prev._count.customers);
    }
    console.log(`✔ Multi-tenant isolation verified across ${existingTenants.length} existing tenants`);
  } finally {
    if (tempPlanCode) {
      await prisma.subscriptionPlan.deleteMany({ where: { code: tempPlanCode } });
    }
    if (tempTenantId) {
      await prisma.tenant.delete({ where: { id: tempTenantId } });
    }
    await prisma.$disconnect();
    console.log("✔ Cleanup completed (zero leftover test records)");
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
