import crypto from "crypto";
import { prisma } from "@/lib/prisma";

export interface TenantBackupSnapshot {
  version: string;
  tenantId: string;
  exportedAt: string;
  tenant: Record<string, unknown>;
  subscription: Record<string, unknown> | null;
  categories: Record<string, unknown>[];
  products: Record<string, unknown>[];
  variants: Record<string, unknown>[];
  customers: Record<string, unknown>[];
  creditAccounts: Record<string, unknown>[];
  creditPayments: Record<string, unknown>[];
  cashSessions: Record<string, unknown>[];
  cashMovements: Record<string, unknown>[];
  sales: Record<string, unknown>[];
  saleItems: Record<string, unknown>[];
  salePayments: Record<string, unknown>[];
  creditNotes: Record<string, unknown>[];
  inventoryMovements: Record<string, unknown>[];
  supplierPurchases: Record<string, unknown>[];
}

export async function createTenantBackupSnapshot(params: {
  tenantId: string;
  backupType: "MANUAL" | "PRE_RESET" | "SCHEDULED";
  actorUserId?: string | null;
  actorName?: string;
  note?: string;
}) {
  const { tenantId } = params;

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    throw new Error("Comercio no encontrado para respaldar.");
  }

  // Consultas estrictamente filtradas por tenantId (excluyendo secretos cifrados y contraseñas)
  const [
    subscription,
    categories,
    products,
    variants,
    customers,
    creditAccounts,
    creditPayments,
    cashSessions,
    cashMovements,
    sales,
    creditNotes,
    inventoryMovements,
    supplierPurchases,
  ] = await Promise.all([
    prisma.subscription.findUnique({ where: { tenantId } }),
    prisma.category.findMany({ where: { tenantId } }),
    prisma.product.findMany({ where: { tenantId } }),
    prisma.productVariant.findMany({ where: { tenantId } }),
    prisma.customer.findMany({ where: { tenantId } }),
    prisma.creditAccount.findMany({ where: { tenantId } }),
    prisma.creditPayment.findMany({ where: { tenantId } }),
    prisma.cashRegisterSession.findMany({ where: { tenantId } }),
    prisma.cashMovement.findMany({ where: { tenantId } }),
    prisma.sale.findMany({ where: { tenantId } }),
    prisma.creditNote.findMany({ where: { tenantId } }),
    prisma.inventoryMovement.findMany({ where: { tenantId } }),
    prisma.supplierPurchase.findMany({ where: { tenantId } }),
  ]);

  const saleIds = sales.map((s) => s.id);
  const [saleItems, salePayments] =
    saleIds.length > 0
      ? await Promise.all([
          prisma.saleItem.findMany({ where: { saleId: { in: saleIds } } }),
          prisma.salePayment.findMany({ where: { saleId: { in: saleIds } } }),
        ])
      : [[], []];

  const snapshot: TenantBackupSnapshot = {
    version: "1.0",
    tenantId,
    exportedAt: new Date().toISOString(),
    tenant: tenant as unknown as Record<string, unknown>,
    subscription: (subscription as unknown as Record<string, unknown>) || null,
    categories: categories as unknown as Record<string, unknown>[],
    products: products as unknown as Record<string, unknown>[],
    variants: variants as unknown as Record<string, unknown>[],
    customers: customers as unknown as Record<string, unknown>[],
    creditAccounts: creditAccounts as unknown as Record<string, unknown>[],
    creditPayments: creditPayments as unknown as Record<string, unknown>[],
    cashSessions: cashSessions as unknown as Record<string, unknown>[],
    cashMovements: cashMovements as unknown as Record<string, unknown>[],
    sales: sales as unknown as Record<string, unknown>[],
    saleItems: saleItems as unknown as Record<string, unknown>[],
    salePayments: salePayments as unknown as Record<string, unknown>[],
    creditNotes: creditNotes as unknown as Record<string, unknown>[],
    inventoryMovements: inventoryMovements as unknown as Record<string, unknown>[],
    supplierPurchases: supplierPurchases as unknown as Record<string, unknown>[],
  };

  const snapshotJson = JSON.stringify(snapshot);
  const sizeBytes = Buffer.byteLength(snapshotJson, "utf8");
  const sha256Checksum = crypto
    .createHash("sha256")
    .update(snapshotJson, "utf8")
    .digest("hex");

  const recordCounts = {
    categories: categories.length,
    products: products.length,
    variants: variants.length,
    customers: customers.length,
    creditAccounts: creditAccounts.length,
    creditPayments: creditPayments.length,
    cashSessions: cashSessions.length,
    cashMovements: cashMovements.length,
    sales: sales.length,
    saleItems: saleItems.length,
    salePayments: salePayments.length,
    creditNotes: creditNotes.length,
    inventoryMovements: inventoryMovements.length,
    supplierPurchases: supplierPurchases.length,
  };

  const backup = await prisma.tenantBackup.create({
    data: {
      tenantId,
      createdByUserId: params.actorUserId || null,
      createdByName: params.actorName || "Sistema",
      backupType: params.backupType,
      status: "COMPLETED",
      sizeBytes,
      sha256Checksum,
      recordCountsJson: JSON.stringify(recordCounts),
      snapshotJson,
      note: (params.note || "").slice(0, 300),
      verifiedAt: new Date(),
    },
    select: {
      id: true,
      tenantId: true,
      createdByName: true,
      backupType: true,
      status: true,
      sizeBytes: true,
      sha256Checksum: true,
      recordCountsJson: true,
      note: true,
      verifiedAt: true,
      createdAt: true,
    },
  });

  return { backup, recordCounts };
}

export async function verifyTenantBackupIntegrity(backupId: string) {
  const backup = await prisma.tenantBackup.findUnique({ where: { id: backupId } });
  if (!backup) return null;

  const computed = crypto
    .createHash("sha256")
    .update(backup.snapshotJson, "utf8")
    .digest("hex");
  const valid = computed === backup.sha256Checksum;

  if (valid) {
    await prisma.tenantBackup.update({
      where: { id: backupId },
      data: { verifiedAt: new Date() },
    });
  }

  return {
    backupId: backup.id,
    tenantId: backup.tenantId,
    expectedChecksum: backup.sha256Checksum,
    computedChecksum: computed,
    sizeBytes: backup.sizeBytes,
    valid,
    verifiedAt: valid ? new Date().toISOString() : null,
  };
}
