import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { round2 } from "@/lib/format";

function getCrTodayStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isIsoDate(val: string | null): val is string {
  return Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(val));
}

function csvCell(val: string | number): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "ACCOUNTANT"]);
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "json").toLowerCase();

    if (format === "csv") {
      const denied = assertPlanFeature(session, "REPORTS_EXPORT");
      if (denied) return denied;
    } else {
      const denied = assertPlanFeature(session, "FINANCIAL_REPORTS");
      if (denied) return denied;
    }

    const todayCr = getCrTodayStr();
    const defaultFrom = `${todayCr.slice(0, 7)}-01`;
    const fromStr = isIsoDate(searchParams.get("from"))
      ? searchParams.get("from")!
      : defaultFrom;
    const toStr = isIsoDate(searchParams.get("to"))
      ? searchParams.get("to")!
      : todayCr;

    const startDate = new Date(`${fromStr}T00:00:00-06:00`);
    const endDate = new Date(`${toStr}T23:59:59.999-06:00`);

    const [sales, creditNotes, lossMovements, cashCloses, acceptedPurchases] = await Promise.all([
      prisma.sale.findMany({
        where: {
          tenantId: session.tenantId,
          createdAt: { gte: startDate, lte: endDate },
        },
        include: {
          user: { select: { id: true, name: true, role: true } },
          items: {
            include: {
              product: { select: { cost: true } },
            },
          },
          payments: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.creditNote.findMany({
        where: {
          tenantId: session.tenantId,
          createdAt: { gte: startDate, lte: endDate },
        },
        include: {
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.inventoryMovement.findMany({
        where: {
          tenantId: session.tenantId,
          type: { in: ["LOSS", "INTERNAL_USE", "ADJUSTMENT"] },
          quantityDelta: { lt: 0 },
          createdAt: { gte: startDate, lte: endDate },
        },
        include: {
          product: { select: { name: true, sku: true, unitOfMeasure: true, cost: true } },
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cashRegisterSession.findMany({
        where: {
          tenantId: session.tenantId,
          status: "CLOSED",
          closedAt: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          difference: true,
          closedAt: true,
          user: { select: { name: true } },
        },
      }),
      prisma.supplierPurchase.findMany({
        where: {
          tenantId: session.tenantId,
          acceptanceStatus: { in: ["ACCEPTED", "PARTIAL_ACCEPTED"] },
          issueDate: { gte: startDate, lte: endDate },
        },
        select: {
          id: true,
          total: true,
          taxTotal: true,
        },
      }),
    ]);

    let grossSalesCrc = 0;
    let grossSubtotalNet = 0;
    let grossTaxTotal = 0;
    let discountsTotalCrc = 0;
    let cogsCrc = 0;

    const ivaMap = new Map<
      number,
      { rate: number; label: string; netBase: number; taxAmount: number; total: number }
    >();
    for (const rate of [0, 1, 2, 4, 8, 13]) {
      ivaMap.set(rate, {
        rate,
        label: rate === 0 ? "Exento (0%)" : `IVA ${rate}%`,
        netBase: 0,
        taxAmount: 0,
        total: 0,
      });
    }

    const paymentMap = new Map<string, { methodLabel: string; amount: number; count: number }>();
    const userMap = new Map<
      string,
      {
        userId: string;
        name: string;
        role: string;
        salesCount: number;
        salesTotalCrc: number;
        creditNotesCount: number;
        creditNotesTotalCrc: number;
        lossesCount: number;
        lossesCrc: number;
      }
    >();

    for (const s of sales) {
      grossSalesCrc = round2(grossSalesCrc + s.total);
      grossSubtotalNet = round2(grossSubtotalNet + s.subtotal);
      grossTaxTotal = round2(grossTaxTotal + s.taxTotal);
      discountsTotalCrc = round2(discountsTotalCrc + s.discountTotal);

      let saleReturnedTotal = 0;
      for (const item of s.items) {
        const retQty = Math.min(item.quantity, item.returnedQty || 0);
        const keepRatio =
          item.quantity > 0 ? Math.max(0, (item.quantity - retQty) / item.quantity) : 1;
        const keptNet = round2(item.netAmount * keepRatio);
        const keptTax = round2(item.taxAmount * keepRatio);
        const keptTotal = round2(item.lineTotal * keepRatio);
        saleReturnedTotal = round2(saleReturnedTotal + (item.lineTotal - keptTotal));

        const keptUnits = Math.max(0, round2(item.quantity - retQty));
        cogsCrc = round2(cogsCrc + keptUnits * (item.product?.cost || 0));

        const bucket = ivaMap.get(item.ivaRate) || {
          rate: item.ivaRate,
          label: `IVA ${item.ivaRate}%`,
          netBase: 0,
          taxAmount: 0,
          total: 0,
        };
        bucket.netBase = round2(bucket.netBase + keptNet);
        bucket.taxAmount = round2(bucket.taxAmount + keptTax);
        bucket.total = round2(bucket.total + keptTotal);
        ivaMap.set(item.ivaRate, bucket);
      }

      const netSaleRatio =
        s.total > 0 ? Math.max(0, (s.total - saleReturnedTotal) / s.total) : 1;
      for (const p of s.payments) {
        const prevPay = paymentMap.get(p.methodLabel) || {
          methodLabel: p.methodLabel,
          amount: 0,
          count: 0,
        };
        prevPay.amount = round2(prevPay.amount + p.amountCrc * netSaleRatio);
        prevPay.count += 1;
        paymentMap.set(p.methodLabel, prevPay);
      }

      const uEntry = userMap.get(s.userId) || {
        userId: s.userId,
        name: s.user?.name || "Usuario",
        role: s.user?.role || "",
        salesCount: 0,
        salesTotalCrc: 0,
        creditNotesCount: 0,
        creditNotesTotalCrc: 0,
        lossesCount: 0,
        lossesCrc: 0,
      };
      uEntry.salesCount += 1;
      uEntry.salesTotalCrc = round2(uEntry.salesTotalCrc + (s.total - saleReturnedTotal));
      userMap.set(s.userId, uEntry);
    }

    let creditNotesTotalCrc = 0;
    let creditNotesSubtotalNet = 0;
    let creditNotesTaxTotal = 0;
    for (const nc of creditNotes) {
      creditNotesTotalCrc = round2(creditNotesTotalCrc + nc.total);
      creditNotesSubtotalNet = round2(creditNotesSubtotalNet + nc.subtotal);
      creditNotesTaxTotal = round2(creditNotesTaxTotal + nc.taxTotal);

      const uEntry = userMap.get(nc.userId) || {
        userId: nc.userId,
        name: nc.user?.name || "Usuario",
        role: "",
        salesCount: 0,
        salesTotalCrc: 0,
        creditNotesCount: 0,
        creditNotesTotalCrc: 0,
        lossesCount: 0,
        lossesCrc: 0,
      };
      uEntry.creditNotesCount += 1;
      uEntry.creditNotesTotalCrc = round2(uEntry.creditNotesTotalCrc + nc.total);
      userMap.set(nc.userId, uEntry);
    }

    let inventoryLossCrc = 0;
    const inventoryLosses = lossMovements.map((m) => {
      const unitCost = m.unitCost || m.product?.cost || 0;
      const totalCost = round2(Math.abs(m.quantityDelta) * unitCost);
      inventoryLossCrc = round2(inventoryLossCrc + totalCost);

      if (m.userId) {
        const uEntry = userMap.get(m.userId) || {
          userId: m.userId,
          name: m.user?.name || "Usuario",
          role: "",
          salesCount: 0,
          salesTotalCrc: 0,
          creditNotesCount: 0,
          creditNotesTotalCrc: 0,
          lossesCount: 0,
          lossesCrc: 0,
        };
        uEntry.lossesCount += 1;
        uEntry.lossesCrc = round2(uEntry.lossesCrc + totalCost);
        userMap.set(m.userId, uEntry);
      }

      return {
        id: m.id,
        date: m.createdAt,
        productName: m.product?.name || "Producto",
        sku: m.product?.sku || "",
        type: m.type,
        quantity: Math.abs(m.quantityDelta),
        unitOfMeasure: m.product?.unitOfMeasure || "Unid",
        unitCost,
        totalCostCrc: totalCost,
        note: m.note,
        userName: m.user?.name || "Usuario",
      };
    });

    const cashDifferenceCrc = round2(
      cashCloses.reduce((sum, c) => sum + (c.difference || 0), 0)
    );

    const purchasesTotalCrc = round2(
      acceptedPurchases.reduce((sum, p) => sum + p.total, 0)
    );
    const purchaseTaxCreditCrc = round2(
      acceptedPurchases.reduce((sum, p) => sum + p.taxTotal, 0)
    );

    const netRevenueWithTaxCrc = round2(grossSalesCrc - creditNotesTotalCrc);
    const netRevenueExclTaxCrc = round2(grossSubtotalNet - creditNotesSubtotalNet);
    const netTaxTotalCrc = round2(grossTaxTotal - creditNotesTaxTotal);
    const estimatedIvaPayableCrc = round2(netTaxTotalCrc - purchaseTaxCreditCrc);
    const grossProfitCrc = round2(netRevenueExclTaxCrc - cogsCrc);
    const netOperatingProfitCrc = round2(grossProfitCrc - inventoryLossCrc);
    const grossMarginPct =
      netRevenueExclTaxCrc > 0
        ? round2((grossProfitCrc / netRevenueExclTaxCrc) * 100)
        : 0;

    const pnl = {
      grossSalesCrc,
      creditNotesTotalCrc,
      netRevenueWithTaxCrc,
      netRevenueExclTaxCrc,
      netTaxTotalCrc,
      purchasesTotalCrc,
      purchaseTaxCreditCrc,
      estimatedIvaPayableCrc,
      discountsTotalCrc,
      cogsCrc,
      inventoryLossCrc,
      cashDifferenceCrc,
      grossProfitCrc,
      netOperatingProfitCrc,
      grossMarginPct,
      salesCount: sales.length,
      creditNotesCount: creditNotes.length,
      purchasesCount: acceptedPurchases.length,
    };

    const ivaSummary = Array.from(ivaMap.values()).sort((a, b) => a.rate - b.rate);
    const paymentBreakdown = Array.from(paymentMap.values()).sort(
      (a, b) => b.amount - a.amount
    );
    const userPerformance = Array.from(userMap.values()).sort(
      (a, b) => b.salesTotalCrc - a.salesTotalCrc
    );

    if (format === "csv") {
      const lines: string[] = [
        [csvCell("REPORTE FINANCIERO YOB.POS"), csvCell(`Periodo ${fromStr} a ${toStr}`)].join(","),
        "",
        [csvCell("ESTADO DE GANANCIAS Y PERDIDAS (P&L)"), csvCell("Monto CRC")].join(","),
        [csvCell("Ventas Brutas (IVA incluido)"), pnl.grossSalesCrc.toFixed(2)].join(","),
        [csvCell("Devoluciones / Notas de Credito"), (-pnl.creditNotesTotalCrc).toFixed(2)].join(","),
        [csvCell("Ingresos Netos (sin IVA)"), pnl.netRevenueExclTaxCrc.toFixed(2)].join(","),
        [csvCell("Debito Fiscal IVA Neto"), pnl.netTaxTotalCrc.toFixed(2)].join(","),
        [csvCell("Costo de Mercaderia Vendida (COGS)"), (-pnl.cogsCrc).toFixed(2)].join(","),
        [csvCell("Utilidad Bruta"), pnl.grossProfitCrc.toFixed(2)].join(","),
        [csvCell("Perdidas por Mermas y Salidas de Inventario"), (-pnl.inventoryLossCrc).toFixed(2)].join(","),
        [csvCell("Utilidad Operativa Neta"), pnl.netOperatingProfitCrc.toFixed(2)].join(","),
        [csvCell("Descuentos Otorgados"), pnl.discountsTotalCrc.toFixed(2)].join(","),
        [csvCell("Diferencias Acumuladas de Caja"), pnl.cashDifferenceCrc.toFixed(2)].join(","),
        "",
        [csvCell("RESUMEN FISCAL IVA (D-104)"), csvCell("Base Neta"), csvCell("IVA Neto"), csvCell("Total")].join(","),
        ...ivaSummary.map((row) =>
          [
            csvCell(row.label),
            row.netBase.toFixed(2),
            row.taxAmount.toFixed(2),
            row.total.toFixed(2),
          ].join(",")
        ),
        "",
        [csvCell("RENDIMIENTO POR USUARIO"), csvCell("Ventas #"), csvCell("Ventas Netas CRC"), csvCell("NC #"), csvCell("NC Total CRC"), csvCell("Mermas CRC")].join(","),
        ...userPerformance.map((u) =>
          [
            csvCell(u.name),
            u.salesCount,
            u.salesTotalCrc.toFixed(2),
            u.creditNotesCount,
            u.creditNotesTotalCrc.toFixed(2),
            u.lossesCrc.toFixed(2),
          ].join(",")
        ),
      ];
      return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-reporte-${fromStr}-a-${toStr}.csv"`,
        },
      });
    }

    return NextResponse.json({
      period: { from: fromStr, to: toStr },
      pnl,
      ivaSummary,
      paymentBreakdown,
      userPerformance,
      inventoryLosses,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
