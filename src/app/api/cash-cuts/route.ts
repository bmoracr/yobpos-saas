import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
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
      where.OR = [{ userId }, { closedByUserId: userId }];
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

    const [sessions, users, allMeta] = await Promise.all([
      prisma.cashRegisterSession.findMany({
        where,
        select: { id: true },
        orderBy: [{ status: "asc" }, { openedAt: "desc" }],
        take: 120,
      }),
      prisma.user.findMany({
        where: { tenantId: session.tenantId },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
      }),
      prisma.cashRegisterSession.findMany({
        where: { tenantId: session.tenantId },
        select: { registerLabel: true, branchCode: true },
        distinct: ["registerLabel", "branchCode"],
      }),
    ]);

    const summaries = (
      await Promise.all(
        sessions.map((s) => getCashSessionSummary(s.id, session.tenantId))
      )
    ).filter((s): s is NonNullable<typeof s> => Boolean(s));

    if (format === "csv") {
      const headers = [
        "Estado",
        "Caja",
        "Sucursal",
        "Abrio",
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
      const rows = summaries.map((c) => [
        c.status === "OPEN" ? "ABIERTA" : "CERRADA",
        c.registerLabel,
        c.branchCode,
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

    for (const c of summaries) {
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

    const registers = Array.from(
      new Set(allMeta.map((m) => m.registerLabel).filter(Boolean))
    ).sort();
    const branches = Array.from(
      new Set(allMeta.map((m) => m.branchCode).filter(Boolean))
    ).sort();

    return NextResponse.json({
      cuts: summaries.map((c) => ({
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
        openedBy: c.openedBy,
        closedBy: c.closedBy,
        metrics: c.metrics,
      })),
      totals: {
        openCount,
        closedCount,
        totalSales,
        totalCreditPayments,
        totalCreditSettlements,
        totalManualIn,
        totalManualOut,
        totalDifference,
      },
      filters: {
        users,
        registers,
        branches,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
