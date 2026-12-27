import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

// Bitácora global inmutable (append-only): solo consulta y exportación CSV.
export async function GET(request: Request) {
  try {
    await requirePlatformSession("AUDIT_GLOBAL_VIEW");
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const action = (searchParams.get("action") || "").trim();
    const severity = (searchParams.get("severity") || "").trim();
    const tenantId = (searchParams.get("tenantId") || "").trim();
    const format = (searchParams.get("format") || "").trim();
    const limit = Math.min(500, Math.max(10, Number(searchParams.get("limit") || "120")));

    const where: Record<string, unknown> = {};
    if (action) where.action = action;
    if (severity) where.severity = severity;
    if (tenantId) where.targetTenantId = tenantId;

    const logs = await prisma.platformAuditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    const filtered = q
      ? logs.filter((l) => {
          const hay = [
            l.operationId,
            l.actorName,
            l.actorRole,
            l.action,
            l.targetTenantName,
            l.summary,
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
      : logs;

    if (format === "csv") {
      const headers = [
        "operation_id",
        "fecha",
        "actor",
        "rol",
        "accion",
        "modulo",
        "comercio",
        "severidad",
        "resultado",
        "resumen",
        "antes_json",
        "despues_json",
      ];
      const rows = filtered.map((l) => [
        l.operationId,
        l.createdAt.toISOString(),
        l.actorName,
        l.actorRole,
        l.action,
        l.module,
        l.targetTenantName,
        l.severity,
        l.result,
        l.summary,
        l.beforeJson,
        l.afterJson,
      ]);
      const csv = [headers, ...rows]
        .map((row) => row.map(escapeCsvCell).join(","))
        .join("\r\n");

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="yobpos-auditoria-global.csv"',
        },
      });
    }

    return NextResponse.json({
      logs: filtered,
      total: filtered.length,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
