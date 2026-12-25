import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const { searchParams } = new URL(request.url);
    const status = (searchParams.get("status") || "ALL").toUpperCase();
    const userId = (searchParams.get("userId") || "").trim();
    const registerLabel = (searchParams.get("registerLabel") || "").trim();
    const branchCode = (searchParams.get("branchCode") || "").trim();
    const from = (searchParams.get("from") || "").trim();
    const to = (searchParams.get("to") || "").trim();
    const format = (searchParams.get("format") || "").toLowerCase();

    const where: Record<string, unknown> = { tenantId: session.tenantId };
    if (status === "OPEN" || status === "CLOSED") {
      where.status = status;
    }
    if (userId) {
      where.OR = [
        { userId },
        { openedByUserId: userId },
        { closedByUserId: userId },
      ];
    }
    if (registerLabel) {
      where.registerLabel = registerLabel;
    }
    if (branchCode) {
      where.branchCode = branchCode;
    }
    if (from || to) {
      const openedAt: Record<string, Date> = {};
      if (from) {
        const dFrom = new Date(`${from}T00:00:00-06:00`);
        if (!Number.isNaN(dFrom.getTime())) openedAt.gte = dFrom;
      }
      if (to) {
        const dTo = new Date(`${to}T23:59:59-06:00`);
        if (!Number.isNaN(dTo.getTime())) openedAt.lte = dTo;
      }
      if (Object.keys(openedAt).length > 0) {
        where.openedAt = openedAt;
      }
    }

    const [sessions, allUsers, openSessions, allMeta] = await Promise.all([
      prisma.cashRegisterSession.findMany({
        where,
        select: { id: true },
        orderBy: [{ status: "asc" }, { openedAt: "desc" }],
        take: 150,
      }),
      prisma.user.findMany({
        where: { tenantId: session.tenantId, isActive: true },
        select: { id: true, name: true, email: true, role: true },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      }),
      prisma.cashRegisterSession.findMany({
        where: { tenantId: session.tenantId, status: "OPEN" },
        select: { id: true, userId: true },
        orderBy: { openedAt: "desc" },
      }),
      prisma.cashRegisterSession.findMany({
        where: { tenantId: session.tenantId },
        select: { registerLabel: true, branchCode: true },
        distinct: ["registerLabel", "branchCode"],
      }),
    ]);

    const [summaries, openSummaries] = await Promise.all([
      Promise.all(
        sessions.map((s) => getCashSessionSummary(s.id, session.tenantId))
      ),
      Promise.all(
        openSessions.map((s) => getCashSessionSummary(s.id, session.tenantId))
      ),
    ]);

    const cleanSummaries = summaries.filter(
      (s): s is NonNullable<typeof s> => Boolean(s)
    );
    const openByUser = new Map<string, NonNullable<(typeof openSummaries)[number]>>();
    for (const os of openSummaries) {
      if (os) openByUser.set(os.responsibleUser.id, os);
    }

    if (format === "csv") {
      const headers = [
        "Estado",
        "Caja",
        "Sucursal",
        "Responsable",
        "AutorizoApertura",
        "FechaApertura",
        "Cerro",
        "FechaCierre",
        "FondoInicial",
        "VentasEfectivo",
        "VentasSINPE",
        "VentasTarjeta",
        "VentasOtros",
        "TotalVentas",
        "AbonosFiado",
        "CancelacionesFiado",
        "OtrosIngresos",
        "Salidas",
        "EfectivoEsperado",
        "EfectivoContado",
        "Diferencia",
      ];
      const rows = cleanSummaries.map((c) => [
        c.status === "OPEN" ? "ABIERTA" : "CERRADA",
        c.registerLabel,
        c.branchCode,
        c.responsibleUser.name,
        c.openedBy.name,
        c.openedAt.toISOString(),
        c.closedBy?.name || "",
        c.closedAt ? c.closedAt.toISOString() : "",
        c.openingAmount,
        c.metrics.cashSales,
        c.metrics.sinpeSales,
        c.metrics.cardSales,
        round2(c.metrics.transferSales + c.metrics.otherSales),
        c.metrics.totalGrossSales,
        c.metrics.creditPaymentsTotal,
        c.metrics.creditSettlementsTotal,
        c.metrics.manualCashIn,
        c.metrics.manualCashOut,
        c.metrics.expectedCash,
        c.countedCash ?? "",
        c.difference ?? "",
      ]);
      const csv =
        "\uFEFF" +
        [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-cortes-caja.csv"`,
        },
      });
    }

    let openCount = 0;
    let closedCount = 0;
    let totalSales = 0;
    let totalCreditPayments = 0;
    let totalCreditSettlements = 0;
    let totalManualIn = 0;
    let totalManualOut = 0;
    let totalDifference = 0;

    for (const c of cleanSummaries) {
      if (c.status === "OPEN") openCount += 1;
      else closedCount += 1;
      totalSales = round2(totalSales + c.metrics.totalGrossSales);
      totalCreditPayments = round2(totalCreditPayments + c.metrics.creditPaymentsTotal);
      totalCreditSettlements = round2(
        totalCreditSettlements + c.metrics.creditSettlementsTotal
      );
      totalManualIn = round2(totalManualIn + c.metrics.manualCashIn);
      totalManualOut = round2(totalManualOut + c.metrics.manualCashOut);
      if (c.status === "CLOSED" && typeof c.difference === "number") {
        totalDifference = round2(totalDifference + c.difference);
      }
    }

    const operatorRoster = allUsers
      .filter((u) => canRole(u.role, "CASH_REGISTER_OPERATE"))
      .map((u) => {
        const openShift = openByUser.get(u.id) || null;
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          hasOpenShift: Boolean(openShift),
          openShift: openShift
            ? {
                id: openShift.id,
                registerLabel: openShift.registerLabel,
                branchCode: openShift.branchCode,
                openingAmount: openShift.openingAmount,
                openedAt: openShift.openedAt,
                openedBy: openShift.openedBy,
                metrics: openShift.metrics,
              }
            : null,
        };
      });

    const registers = Array.from(
      new Set(allMeta.map((m) => m.registerLabel).filter(Boolean))
    ).sort();
    const branches = Array.from(
      new Set(allMeta.map((m) => m.branchCode).filter(Boolean))
    ).sort();

    return NextResponse.json({
      cuts: cleanSummaries.map((c) => ({
        id: c.id,
        status: c.status,
        registerLabel: c.registerLabel,
        branchCode: c.branchCode,
        openingAmount: c.openingAmount,
        openedAt: c.openedAt,
        closedAt: c.closedAt,
        countedCash: c.countedCash,
        difference: c.difference,
        notes: c.notes,
        responsibleUser: c.responsibleUser,
        openedBy: c.openedBy,
        closedBy: c.closedBy,
        metrics: c.metrics,
      })),
      operatorRoster,
      totals: {
        openCount,
        closedCount,
        rosterOpenCount: operatorRoster.filter((o) => o.hasOpenShift).length,
        rosterPendingCount: operatorRoster.filter((o) => !o.hasOpenShift).length,
        totalSales,
        totalCreditPayments,
        totalCreditSettlements,
        totalManualIn,
        totalManualOut,
        totalDifference,
      },
      filters: {
        users: allUsers.map((u) => ({ id: u.id, name: u.name, role: u.role })),
        registers,
        branches,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
