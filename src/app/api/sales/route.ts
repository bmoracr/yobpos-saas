import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { canRole } from "@/lib/rbac";
import { getPaymentMethodLabel, getTariffCodeForIvaRate } from "@/lib/constants";
import { round2 } from "@/lib/format";
import {
  buildHaciendaXmlV44,
  calculateLineAmounts,
  generateClaveCR,
  generateConsecutive,
} from "@/lib/hacienda";
import { trackServerEvent } from "@/lib/telemetry";
import { recordAuditLog } from "@/lib/audit";

const saleItemSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().nullable().optional(),
  quantity: z.number().positive("La cantidad debe ser mayor a 0."),
  discount: z.number().min(0).optional().default(0),
});

const salePaymentSchema = z.object({
  methodCode: z.enum(["01", "02", "04", "06", "99"]),
  receivedCurrency: z.enum(["CRC", "USD"]).default("CRC"),
  receivedAmount: z.number().positive("El monto del pago debe ser mayor a 0."),
  reference: z.string().trim().optional().nullable(),
});

const createSaleSchema = z.object({
  docType: z.enum(["TE", "FE"]).default("TE"),
  customer: z
    .object({
      name: z.string().trim().optional().default("Cliente Contado"),
      idType: z.string().trim().optional().default("01"),
      taxId: z.string().trim().optional().default(""),
      email: z.string().trim().optional().default(""),
      activity: z.string().trim().optional().default(""),
    })
    .optional(),
  items: z.array(saleItemSchema).min(1, "Agregue al menos un producto al carrito."),
  payments: z.array(salePaymentSchema).min(1, "Registre al menos un método de pago."),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER", "ACCOUNTANT"]);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const docType = searchParams.get("docType") || "";
    const methodCode = searchParams.get("methodCode") || "";
    const format = (searchParams.get("format") || "").toLowerCase();

    if (format === "csv") {
      if (!canRole(session.role, "SALES_EXPORT_CSV")) {
        return NextResponse.json(
          { error: "Solo el Dueño o Supervisor puede exportar reportes CSV." },
          { status: 403 }
        );
      }
      const denied = assertPlanFeature(session, "REPORTS_EXPORT");
      if (denied) return denied;
    }

    const sales = await prisma.sale.findMany({
      where: {
        tenantId: session.tenantId,
        ...(docType ? { docType } : {}),
        ...(methodCode
          ? {
              payments: {
                some: { methodCode },
              },
            }
          : {}),
      },
      include: {
        user: { select: { id: true, name: true } },
        items: true,
        payments: true,
        creditNotes: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const filtered = q
      ? sales.filter(
          (s) =>
            s.consecutive.toLowerCase().includes(q) ||
            s.clave.toLowerCase().includes(q) ||
            s.customerName.toLowerCase().includes(q) ||
            s.customerTaxId.toLowerCase().includes(q) ||
            s.payments.some((p) => (p.reference || "").toLowerCase().includes(q))
        )
      : sales;

    if (format === "csv") {
      const csvEscape = (val: string | number) => {
        const str = String(val ?? "");
        return `"${str.replace(/"/g, '""')}"`;
      };
      const header = [
        "Fecha",
        "Consecutivo",
        "Tipo",
        "Cliente",
        "Cedula",
        "EstadoHacienda",
        "EstadoVenta",
        "MetodosPago",
        "Subtotal",
        "Descuento",
        "IVA",
        "Total",
      ].join(",");
      const rows = filtered.map((s) =>
        [
          csvEscape(new Date(s.createdAt).toISOString()),
          csvEscape(s.consecutive),
          csvEscape(s.docType),
          csvEscape(s.customerName),
          csvEscape(s.customerTaxId),
          csvEscape(s.haciendaStatus),
          csvEscape(s.status),
          csvEscape(s.payments.map((p) => `${p.methodLabel} (${p.receivedCurrency})`).join(" + ")),
          s.subtotal.toFixed(2),
          s.discountTotal.toFixed(2),
          s.taxTotal.toFixed(2),
          s.total.toFixed(2),
        ].join(",")
      );
      const csv = `\uFEFF${[header, ...rows].join("\r\n")}`;
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="yobpos-ventas.csv"',
        },
      });
    }

    return NextResponse.json({ sales: filtered });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const body = await request.json();
    const parsed = createSaleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de venta inválidos." },
        { status: 400 }
      );
    }

    const { docType, customer, items, payments } = parsed.data;

    if (
      payments.length > 1 ||
      payments.some((p) => p.receivedCurrency === "USD")
    ) {
      const denied = assertPlanFeature(session, "MIXED_MULTI_CURRENCY");
      if (denied) return denied;
    }

    if (docType === "FE") {
      if (!customer?.name || customer.name.trim().length < 2) {
        return NextResponse.json(
          { error: "La Factura Electrónica requiere el nombre del cliente." },
          { status: 400 }
        );
      }
      if (!customer?.taxId || customer.taxId.replace(/\D/g, "").length < 9) {
        return NextResponse.json(
          { error: "La Factura Electrónica requiere una cédula válida (9+ dígitos)." },
          { status: 400 }
        );
      }
    }

    const openShift = await prisma.cashRegisterSession.findFirst({
      where: {
        tenantId: session.tenantId,
        userId: session.userId,
        status: "OPEN",
      },
    });
    if (!openShift) {
      return NextResponse.json(
        {
          error:
            "No tienes una caja abierta asignada a tu usuario. Solicita apertura de tu caja antes de cobrar.",
        },
        { status: 400 }
      );
    }

    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const dbProducts = await prisma.product.findMany({
      where: {
        tenantId: session.tenantId,
        isActive: true,
        id: { in: productIds },
      },
      include: {
        variants: { where: { isActive: true } },
      },
    });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const resolvedLines: Array<{
      productId: string;
      variantId: string | null;
      productName: string;
      variantLabel: string;
      cabysCode: string;
      unitOfMeasure: string;
      quantity: number;
      unitPrice: number;
      discount: number;
      ivaRate: number;
      ivaTariffCode: string;
      netAmount: number;
      taxAmount: number;
      lineTotal: number;
    }> = [];

    for (const reqItem of items) {
      const product = productMap.get(reqItem.productId);
      if (!product) {
        return NextResponse.json(
          { error: "Uno de los productos seleccionados no existe o está inactivo." },
          { status: 400 }
        );
      }

      let variantLabel = "";
      let variantId: string | null = null;
      let unitPrice = product.price;

      if (product.hasVariants) {
        if (!reqItem.variantId) {
          return NextResponse.json(
            { error: `Seleccione la talla/color para "${product.name}".` },
            { status: 400 }
          );
        }
        const variant = product.variants.find((v) => v.id === reqItem.variantId);
        if (!variant) {
          return NextResponse.json(
            { error: `Variante no encontrada para "${product.name}".` },
            { status: 400 }
          );
        }
        variantId = variant.id;
        variantLabel = `${variant.size} / ${variant.color}`;
        if (variant.priceOverride && variant.priceOverride > 0) {
          unitPrice = variant.priceOverride;
        }
      }

      const qty = product.allowDecimalQty
        ? Math.round(reqItem.quantity * 1000) / 1000
        : Math.max(1, Math.round(reqItem.quantity));

      const calc = calculateLineAmounts(
        unitPrice,
        qty,
        reqItem.discount,
        product.ivaRate
      );

      resolvedLines.push({
        productId: product.id,
        variantId,
        productName: product.name,
        variantLabel,
        cabysCode: product.cabysCode,
        unitOfMeasure: product.unitOfMeasure,
        quantity: qty,
        unitPrice: round2(unitPrice),
        discount: round2(reqItem.discount),
        ivaRate: product.ivaRate,
        ivaTariffCode: product.ivaTariffCode || getTariffCodeForIvaRate(product.ivaRate),
        netAmount: calc.netAmount,
        taxAmount: calc.taxAmount,
        lineTotal: calc.lineTotal,
      });
    }

    const subtotal = round2(resolvedLines.reduce((acc, l) => acc + l.netAmount, 0));
    const discountTotal = round2(resolvedLines.reduce((acc, l) => acc + l.discount, 0));
    const taxTotal = round2(resolvedLines.reduce((acc, l) => acc + l.taxAmount, 0));
    const total = round2(resolvedLines.reduce((acc, l) => acc + l.lineTotal, 0));

    const exchangeRate = session.tenant.usdExchangeRate || 515;
    const rawPayments = payments.map((p) => {
      const tenderedCrc =
        p.receivedCurrency === "USD"
          ? round2(p.receivedAmount * exchangeRate)
          : round2(p.receivedAmount);
      return {
        ...p,
        methodLabel: getPaymentMethodLabel(p.methodCode),
        tenderedCrc,
      };
    });

    const nonCashTotal = round2(
      rawPayments
        .filter((p) => p.methodCode !== "01")
        .reduce((acc, p) => acc + p.tenderedCrc, 0)
    );
    if (nonCashTotal > round2(total + 0.05)) {
      return NextResponse.json(
        { error: "Los pagos con SINPE, tarjeta o transferencia no pueden exceder el total." },
        { status: 400 }
      );
    }

    const totalTenderedCrc = round2(
      rawPayments.reduce((acc, p) => acc + p.tenderedCrc, 0)
    );
    if (totalTenderedCrc + 0.05 < total) {
      return NextResponse.json(
        { error: "El monto recibido es menor al total a cobrar." },
        { status: 400 }
      );
    }

    // Asignar primero medios no efectivos y luego efectivo calculando el vuelto
    let remaining = total;
    const nonCashFirst = [
      ...rawPayments.filter((p) => p.methodCode !== "01"),
      ...rawPayments.filter((p) => p.methodCode === "01"),
    ];
    const allocatedPayments = nonCashFirst.map((p) => {
      const applied = round2(Math.min(p.tenderedCrc, Math.max(0, remaining)));
      remaining = round2(remaining - applied);
      return {
        methodCode: p.methodCode,
        methodLabel: p.methodLabel,
        amountCrc: applied,
        receivedCurrency: p.receivedCurrency,
        receivedAmount: round2(p.receivedAmount),
        reference: p.reference?.trim() || null,
      };
    });

    const changeGiven = round2(Math.max(0, totalTenderedCrc - total));
    const docTypeCode: "01" | "04" = docType === "FE" ? "01" : "04";
    const issueDate = new Date();

    const createdSale = await prisma.$transaction(async (tx) => {
      const updatedTenant = await tx.tenant.update({
        where: { id: session.tenantId },
        data:
          docType === "FE"
            ? { nextFeSeq: { increment: 1 } }
            : { nextTeSeq: { increment: 1 } },
      });

      const seqNumber =
        docType === "FE" ? updatedTenant.nextFeSeq - 1 : updatedTenant.nextTeSeq - 1;

      const consecutive = generateConsecutive(
        updatedTenant.branchCode,
        updatedTenant.terminalCode,
        docTypeCode,
        seqNumber
      );
      const clave = generateClaveCR(updatedTenant.taxId, consecutive, issueDate);

      const xmlPayload = buildHaciendaXmlV44({
        docKind: docType,
        clave,
        consecutive,
        issueDate,
        issuer: {
          legalName: updatedTenant.legalName,
          commercialName: updatedTenant.name,
          idType: updatedTenant.idType,
          taxId: updatedTenant.taxId,
          economicActivity: updatedTenant.economicActivity,
          email: updatedTenant.email,
          address: updatedTenant.address,
        },
        receiver:
          docType === "FE" && customer
            ? {
                name: customer.name,
                idType: customer.idType,
                taxId: customer.taxId,
                email: customer.email,
                activityCode: customer.activity,
              }
            : undefined,
        items: resolvedLines.map((l, idx) => ({
          lineNumber: idx + 1,
          cabysCode: l.cabysCode,
          productName: l.variantLabel ? `${l.productName} (${l.variantLabel})` : l.productName,
          unitOfMeasure: l.unitOfMeasure,
          quantity: l.quantity,
          unitPricePvp: l.unitPrice,
          discount: l.discount,
          ivaRate: l.ivaRate,
          ivaTariffCode: l.ivaTariffCode,
          netAmount: l.netAmount,
          taxAmount: l.taxAmount,
          lineTotal: l.lineTotal,
        })),
        payments: allocatedPayments.map((p) => ({
          methodCode: p.methodCode,
          amountCrc: p.amountCrc,
        })),
        subtotalNet: subtotal,
        discountTotal,
        taxTotal,
        total,
      });

      const sale = await tx.sale.create({
        data: {
          tenantId: session.tenantId,
          sessionId: openShift.id,
          userId: session.userId,
          docType,
          docTypeCode,
          consecutive,
          clave,
          haciendaStatus:
            updatedTenant.haciendaMode === "LOCAL_SIMULATION"
              ? "SIMULATED_ACCEPTED"
              : "PENDING",
          xmlPayload,
          customerName: customer?.name?.trim() || "Cliente Contado",
          customerIdType: docType === "FE" ? customer?.idType || "01" : "",
          customerTaxId: docType === "FE" ? customer?.taxId || "" : "",
          customerEmail: docType === "FE" ? customer?.email || "" : "",
          customerActivity: docType === "FE" ? customer?.activity || "" : "",
          subtotal,
          discountTotal,
          taxTotal,
          total,
          currency: "CRC",
          exchangeRate,
          changeGiven,
          status: "COMPLETED",
          createdAt: issueDate,
          items: {
            create: resolvedLines,
          },
          payments: {
            create: allocatedPayments.filter((p) => p.amountCrc > 0),
          },
        },
        include: {
          user: { select: { id: true, name: true } },
          items: true,
          payments: true,
          creditNotes: true,
        },
      });

      for (const line of resolvedLines) {
        if (line.variantId) {
          await tx.productVariant.update({
            where: { id: line.variantId },
            data: { stock: { decrement: line.quantity } },
          });
        }
        await tx.product.update({
          where: { id: line.productId },
          data: { stock: { decrement: line.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            tenantId: session.tenantId,
            productId: line.productId,
            variantId: line.variantId,
            userId: session.userId,
            type: "SALE",
            referenceType: "SALE",
            referenceId: sale.id,
            quantityDelta: -line.quantity,
            note: `Salida por venta ${consecutive}`,
          },
        });
      }

      return sale;
    });

    await trackServerEvent({
      tenantId: session.tenantId,
      userId: session.userId,
      eventType: "FEATURE_USED",
      module: "pos",
      elementId: "sale_completed",
      path: "/api/sales",
      metadata: {
        docType,
        total,
        methods: allocatedPayments.map((p) => p.methodCode),
      },
    });

    if (createdSale.discountTotal > 0) {
      await recordAuditLog({
        tenantId: session.tenantId,
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: "SALE_DISCOUNT",
        entityType: "SALE",
        entityId: createdSale.id,
        summary: `Aplicó descuento de ₡${createdSale.discountTotal} en tiquete ${createdSale.consecutive}`,
        severity:
          createdSale.discountTotal >= 5000 ||
          createdSale.discountTotal >= createdSale.total * 0.15
            ? "WARN"
            : "INFO",
        amountCrc: createdSale.discountTotal,
        after: {
          consecutive: createdSale.consecutive,
          total: createdSale.total,
          discountTotal: createdSale.discountTotal,
        },
      });
    }

    return NextResponse.json({ sale: createdSale }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
