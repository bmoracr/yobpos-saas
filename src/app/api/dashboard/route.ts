import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);

    const crNow = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const startOfTodayCr = new Date(
      Date.UTC(crNow.getUTCFullYear(), crNow.getUTCMonth(), crNow.getUTCDate(), 6, 0, 0)
    );
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [sales30d, ownOpenShift, anyOpenShift, openShiftsCount, products, totalSalesCount] = await Promise.all([
      prisma.sale.findMany({
        where: {
          tenantId: session.tenantId,
          status: { not: "REFUNDED" },
          createdAt: { gte: thirtyDaysAgo },
        },
        include: {
          items: true,
          payments: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.cashRegisterSession.findFirst({
        where: {
          tenantId: session.tenantId,
          userId: session.userId,
          status: "OPEN",
        },
      }),
      prisma.cashRegisterSession.findFirst({
        where: { tenantId: session.tenantId, status: "OPEN" },
        orderBy: { openedAt: "desc" },
      }),
      prisma.cashRegisterSession.count({
        where: { tenantId: session.tenantId, status: "OPEN" },
      }),
      prisma.product.findMany({
        where: { tenantId: session.tenantId, isActive: true },
        include: { variants: { where: { isActive: true } } },
      }),
      prisma.sale.count({
        where: { tenantId: session.tenantId },
      }),
    ]);
    const openShiftRow = ownOpenShift ?? anyOpenShift;

    let todayTotal = 0;
    let todayCount = 0;
    let monthTotal = 0;
    let monthCount = sales30d.length;

    const paymentTotals: Record<string, { code: string; label: string; amount: number }> = {
      "01": { code: "01", label: "Efectivo", amount: 0 },
      "06": { code: "06", label: "SINPE Móvil", amount: 0 },
      "02": { code: "02", label: "Tarjeta", amount: 0 },
      "04": { code: "04", label: "Transferencia", amount: 0 },
    };

    const productSalesMap = new Map<
      string,
      { productId: string; name: string; quantity: number; revenue: number; unit: string }
    >();

    for (const sale of sales30d) {
      monthTotal = round2(monthTotal + sale.total);
      if (sale.createdAt >= startOfTodayCr) {
        todayTotal = round2(todayTotal + sale.total);
        todayCount += 1;
      }

      for (const p of sale.payments) {
        const key = paymentTotals[p.methodCode] ? p.methodCode : "01";
        paymentTotals[key].amount = round2(paymentTotals[key].amount + p.amountCrc);
      }

      for (const item of sale.items) {
        const prev = productSalesMap.get(item.productId) ?? {
          productId: item.productId,
          name: item.productName,
          quantity: 0,
          revenue: 0,
          unit: item.unitOfMeasure,
        };
        prev.quantity = Math.round((prev.quantity + item.quantity) * 1000) / 1000;
        prev.revenue = round2(prev.revenue + item.lineTotal);
        productSalesMap.set(item.productId, prev);
      }
    }

    const todayAverage = todayCount > 0 ? round2(todayTotal / todayCount) : 0;

    const paymentBreakdown = Object.values(paymentTotals).map((item) => ({
      ...item,
      percentage: monthTotal > 0 ? Math.round((item.amount / monthTotal) * 100) : 0,
    }));

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const lowStockItems: Array<{
      productId: string;
      variantId: string | null;
      name: string;
      detail: string;
      stock: number;
      minStock: number;
      unit: string;
    }> = [];

    for (const product of products) {
      if (product.hasVariants) {
        for (const variant of product.variants) {
          if (variant.stock <= variant.minStock) {
            lowStockItems.push({
              productId: product.id,
              variantId: variant.id,
              name: product.name,
              detail: `Talla ${variant.size} · ${variant.color}`,
              stock: variant.stock,
              minStock: variant.minStock,
              unit: product.unitOfMeasure,
            });
          }
        }
      } else if (product.stock <= product.minStock) {
        lowStockItems.push({
          productId: product.id,
          variantId: null,
          name: product.name,
          detail: product.sku,
          stock: product.stock,
          minStock: product.minStock,
          unit: product.unitOfMeasure,
        });
      }
    }

    const activeShift = openShiftRow
      ? await getCashSessionSummary(openShiftRow.id, session.tenantId)
      : null;

    const onboarding = {
      dismissed: session.tenant.onboardingDismissed,
      tenantName: session.tenant.name,
      brandColor: session.tenant.brandColor,
      logoInitials: session.tenant.logoInitials,
      logoUrl: session.tenant.logoUrl,
      steps: [
        {
          id: "brand",
          title: "Logo e identidad de tu tienda",
          completed: Boolean(session.tenant.logoUrl || session.tenant.logoInitials),
          href: "/app/configuracion",
          cta: "Personalizar",
        },
        {
          id: "catalog",
          title: "Catálogo inicial listo para vender",
          completed: products.length > 0,
          href: "/app/productos",
          cta: "Editar productos",
        },
        {
          id: "fiscal",
          title: "Configura Hacienda v4.4 y pasarelas de pago",
          completed: Boolean(session.tenant.taxId && session.tenant.sinpePhone),
          href: "/app/integraciones",
          cta: "Ir a Integraciones",
        },
        {
          id: "first_sale",
          title: "Haz tu primera venta en Caja POS",
          completed: totalSalesCount > 0,
          href: "/app/pos",
          cta: "Ir a Caja POS",
        },
      ],
    };

    return NextResponse.json({
      kpis: {
        todayTotal,
        todayCount,
        todayAverage,
        monthTotal,
        monthCount,
        totalProducts: products.length,
        lowStockCount: lowStockItems.length,
      },
      paymentBreakdown,
      topProducts,
      lowStockItems: lowStockItems.slice(0, 12),
      activeShift,
      openShiftsCount,
      onboarding,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
