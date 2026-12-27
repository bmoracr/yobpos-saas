import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { ensurePlatformDefaults } from "@/lib/platform-audit";

export async function GET() {
  try {
    await requirePlatformSession("DATABASE_VIEW");
    await ensurePlatformDefaults();

    let dbSizeBytes = 0;
    let dbName = "postgresql";
    let tableStats: Array<{
      tableName: string;
      rowEstimate: number;
      sizeBytes: number;
    }> = [];

    try {
      const sizeRows = await prisma.$queryRaw<
        Array<{ db_name: string; size_bytes: bigint | number }>
      >`SELECT current_database() AS db_name, pg_database_size(current_database()) AS size_bytes`;
      if (sizeRows[0]) {
        dbName = sizeRows[0].db_name;
        dbSizeBytes = Number(sizeRows[0].size_bytes);
      }

      const rawTables = await prisma.$queryRaw<
        Array<{
          table_name: string;
          row_estimate: bigint | number;
          size_bytes: bigint | number;
        }>
      >`SELECT relname AS table_name, GREATEST(reltuples::bigint, 0) AS row_estimate, pg_total_relation_size(relid) AS size_bytes FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 25`;

      tableStats = rawTables.map((t) => ({
        tableName: t.table_name,
        rowEstimate: Number(t.row_estimate),
        sizeBytes: Number(t.size_bytes),
      }));
    } catch (pgErr) {
      console.warn("[YOB.POS DB Stats fallback]", pgErr);
    }

    const [tenants, backups, setting] = await Promise.all([
      prisma.tenant.findMany({
        select: {
          id: true,
          name: true,
          operationalStatus: true,
          businessType: true,
          _count: {
            select: {
              users: true,
              products: true,
              sales: true,
              customers: true,
              cashSessions: true,
              backups: true,
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.tenantBackup.findMany({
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
          tenant: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.platformSetting.findUnique({ where: { id: "global" } }),
    ]);

    let backupPolicy = {
      autoBackupEnabled: false,
      frequency: "WEEKLY",
      retentionCount: 10,
    };
    if (setting?.backupPolicyJson) {
      try {
        backupPolicy = { ...backupPolicy, ...JSON.parse(setting.backupPolicyJson) };
      } catch {
        // default
      }
    }

    return NextResponse.json({
      database: {
        name: dbName,
        architecture: "Multi-tenant compartido (Supabase PostgreSQL · aislamiento estricto por tenantId)",
        sizeBytes: dbSizeBytes,
        tablesCount: tableStats.length,
        tableStats,
        status: "HEALTHY",
      },
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        businessType: t.businessType,
        operationalStatus: t.operationalStatus,
        counts: t._count,
        estimatedRecords:
          t._count.users +
          t._count.products +
          t._count.sales +
          t._count.customers +
          t._count.cashSessions,
      })),
      backups: backups.map((b) => ({
        ...b,
        tenantName: b.tenant.name,
        recordCounts: (() => {
          try {
            return JSON.parse(b.recordCountsJson) as Record<string, number>;
          } catch {
            return {};
          }
        })(),
      })),
      backupPolicy,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
