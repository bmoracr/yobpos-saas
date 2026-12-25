import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { round2 } from "@/lib/format";

function safeParseJson(str: string): Record<string, unknown> | null {
  if (!str) return null;
  try {
    const parsed = JSON.parse(str);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const denied = assertPlanFeature(session, "FRAUD_AUDIT");
    if (denied) return denied;

    const { searchParams } = new URL(request.url);
    const rawDays = Number(searchParams.get("days") || "30");
    const days = [7, 30, 90].includes(rawDays) ? rawDays : 30;
    const filterUserId = (searchParams.get("userId") || "").trim();
    const filterAction = (searchParams.get("action") || "").trim();
    const filterSeverity = (searchParams.get("severity") || "").trim();
    const format = (searchParams.get("format") || "json").toLowerCase();

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [allLogsInWindow, users] = await Promise.all([
      prisma.auditLog.findMany({
        where: {
          tenantId: session.tenantId,
          createdAt: { gte: since },
        },
        orderBy: { createdAt: "desc" },
        take: 400,
      }),
      prisma.user.findMany({
        where: { tenantId: session.tenantId },
        select: { id: true, name: true, username: true, role: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const filteredLogs = allLogsInWindow.filter((log) => {
      if (filterUserId && log.userId !== filterUserId) return false;
      if (filterAction && log.action !== filterAction) return false;
      if (filterSeverity && log.severity !== filterSeverity) return false;
      return true;
    });

    if (format === "csv") {
      const header = [
        "Fecha",
        "Usuario",
        "Rol",
        "Accion",
        "Severidad",
        "Entidad",
        "MontoCRC",
        "Resumen",
        "Antes",
        "Despues",
      ].join(",");
      const rows = filteredLogs.map((l) =>
        [
          csvCell(l.createdAt.toISOString()),
          csvCell(l.userName),
          csvCell(l.userRole),
          csvCell(l.action),
          csvCell(l.severity),
          csvCell(l.entityType),
          l.amountCrc.toFixed(2),
          csvCell(l.summary),
          csvCell(l.beforeJson),
          csvCell(l.afterJson),
        ].join(",")
      );
      return new NextResponse(`\uFEFF${[header, ...rows].join("\r\n")}`, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-auditoria-${days}d.csv"`,
        },
      });
    }

    // Agregación por usuario y detector de anomalías antifraude en tiempo real
    const userAgg = new Map<
      string,
      {
        userId: string;
        userName: string;
        userRole: string;
        totalEvents: number;
        warnCount: number;
        alertCount: number;
        creditNotesCount: number;
        creditNotesAmount: number;
        lossesCount: number;
        lossesAmount: number;
        cashShortagesCount: number;
        cashShortageAmount: number;
        cashOutCount: number;
        cashOutAmount: number;
        priceDropsCount: number;
      }
    >();

    for (const log of allLogsInWindow) {
      const key = log.userId || `anon:${log.userName}`;
      const prev = userAgg.get(key) || {
        userId: log.userId || "",
        userName: log.userName || "Sistema",
        userRole: log.userRole || "",
        totalEvents: 0,
        warnCount: 0,
        alertCount: 0,
        creditNotesCount: 0,
        creditNotesAmount: 0,
        lossesCount: 0,
        lossesAmount: 0,
        cashShortagesCount: 0,
        cashShortageAmount: 0,
        cashOutCount: 0,
        cashOutAmount: 0,
        priceDropsCount: 0,
      };
      prev.totalEvents += 1;
      if (log.severity === "WARN") prev.warnCount += 1;
      if (log.severity === "ALERT") prev.alertCount += 1;

      if (log.action === "CREDIT_NOTE_FULL" || log.action === "CREDIT_NOTE_PARTIAL") {
        prev.creditNotesCount += 1;
        prev.creditNotesAmount = round2(prev.creditNotesAmount + log.amountCrc);
      } else if (log.action === "STOCK_LOSS") {
        prev.lossesCount += 1;
        prev.lossesAmount = round2(prev.lossesAmount + log.amountCrc);
      } else if (log.action === "CASH_CLOSE" && log.amountCrc < 0) {
        prev.cashShortagesCount += 1;
        prev.cashShortageAmount = round2(prev.cashShortageAmount + Math.abs(log.amountCrc));
      } else if (log.action === "CASH_MOVEMENT" && log.severity === "WARN") {
        prev.cashOutCount += 1;
        prev.cashOutAmount = round2(prev.cashOutAmount + log.amountCrc);
      } else if (log.action === "PRICE_CHANGE" && log.severity === "WARN") {
        prev.priceDropsCount += 1;
      }

      userAgg.set(key, prev);
    }

    const anomalyAlerts: Array<{
      id: string;
      severity: "WARN" | "ALERT";
      userName: string;
      title: string;
      detail: string;
      amountCrc: number;
    }> = [];

    for (const u of userAgg.values()) {
      if (u.cashShortagesCount >= 1 && u.cashShortageAmount > 500) {
        anomalyAlerts.push({
          id: `shortage-${u.userName}`,
          severity: u.cashShortagesCount >= 2 || u.cashShortageAmount >= 3000 ? "ALERT" : "WARN",
          userName: u.userName,
          title: "Faltante en cierres de caja",
          detail: `${u.cashShortagesCount} cierre(s) con diferencia negativa acumulada en los últimos ${days} días.`,
          amountCrc: u.cashShortageAmount,
        });
      }
      if (u.creditNotesCount >= 2 || u.creditNotesAmount >= 25000) {
        anomalyAlerts.push({
          id: `cn-${u.userName}`,
          severity: u.creditNotesCount >= 4 || u.creditNotesAmount >= 60000 ? "ALERT" : "WARN",
          userName: u.userName,
          title: "Alto volumen de devoluciones (NC)",
          detail: `${u.creditNotesCount} Notas de Crédito emitidas por ${u.userName}.`,
          amountCrc: u.creditNotesAmount,
        });
      }
      if (u.lossesCount >= 2 || u.lossesAmount >= 10000) {
        anomalyAlerts.push({
          id: `loss-${u.userName}`,
          severity: u.lossesCount >= 4 ? "ALERT" : "WARN",
          userName: u.userName,
          title: "Mermas / salidas repetidas de inventario",
          detail: `${u.lossesCount} salidas negativas registradas al costo.`,
          amountCrc: u.lossesAmount,
        });
      }
      if (u.cashOutCount >= 3 || u.cashOutAmount >= 50000) {
        anomalyAlerts.push({
          id: `cashout-${u.userName}`,
          severity: "WARN",
          userName: u.userName,
          title: "Retiros de efectivo frecuentes o elevados",
          detail: `${u.cashOutCount} retiros manuales realizados en caja.`,
          amountCrc: u.cashOutAmount,
        });
      }
      if (u.priceDropsCount >= 1) {
        anomalyAlerts.push({
          id: `price-${u.userName}`,
          severity: "WARN",
          userName: u.userName,
          title: "Rebajas manuales de precio detectadas",
          detail: `${u.priceDropsCount} producto(s) con reducción de precio registrada.`,
          amountCrc: 0,
        });
      }
    }

    anomalyAlerts.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "ALERT" ? -1 : 1;
      return b.amountCrc - a.amountCrc;
    });

    const userRiskSummary = Array.from(userAgg.values()).sort(
      (a, b) => b.alertCount * 5 + b.warnCount - (a.alertCount * 5 + a.warnCount)
    );

    const summary = {
      totalEvents: allLogsInWindow.length,
      alertEvents: allLogsInWindow.filter((l) => l.severity === "ALERT").length,
      warnEvents: allLogsInWindow.filter((l) => l.severity === "WARN").length,
      totalShortageCrc: round2(
        Array.from(userAgg.values()).reduce((s, u) => s + u.cashShortageAmount, 0)
      ),
      activeAnomalies: anomalyAlerts.length,
    };

    return NextResponse.json({
      days,
      summary,
      anomalyAlerts,
      userRiskSummary,
      users,
      logs: filteredLogs.slice(0, 150).map((l) => ({
        id: l.id,
        userId: l.userId,
        userName: l.userName,
        userRole: l.userRole,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        summary: l.summary,
        severity: l.severity,
        before: safeParseJson(l.beforeJson),
        after: safeParseJson(l.afterJson),
        amountCrc: l.amountCrc,
        createdAt: l.createdAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
