import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";

const purchaseLineSchema = z.object({
  description: z.string().trim().min(1),
  cabysCode: z.string().trim().optional().default(""),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  taxRate: z.number().min(0).optional().default(13),
  taxAmount: z.number().min(0).optional().default(0),
  lineTotal: z.number().min(0),
  productId: z.string().optional().default(""),
});

const createPurchaseSchema = z.object({
  supplierName: z.string().trim().min(2, "Ingrese el nombre del proveedor."),
  supplierTaxId: z.string().trim().optional().default(""),
  invoiceNumber: z.string().trim().optional().default(""),
  clave: z.string().trim().optional().default(""),
  issueDate: z.string().optional(),
  currency: z.enum(["CRC", "USD"]).optional().default("CRC"),
  subtotal: z.number().min(0),
  taxTotal: z.number().min(0),
  total: z.number().positive("El total debe ser mayor a 0."),
  acceptanceStatus: z
    .enum(["ACCEPTED", "PARTIAL_ACCEPTED", "REJECTED"])
    .optional()
    .default("ACCEPTED"),
  xmlFilename: z.string().trim().optional().default(""),
  xmlPayload: z.string().optional().default(""),
  notes: z.string().trim().optional().default(""),
  applyStockToCatalog: z.boolean().optional().default(true),
  items: z.array(purchaseLineSchema).optional().default([]),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY", "ACCOUNTANT"]);
    const purchases = await prisma.supplierPurchase.findMany({
      where: { tenantId: session.tenantId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const accepted = purchases.filter((p) => p.acceptanceStatus !== "REJECTED");
    const acceptedTotalCrc = round2(accepted.reduce((s, p) => s + p.total, 0));
    const ivaCreditCrc = round2(accepted.reduce((s, p) => s + p.taxTotal, 0));

    return NextResponse.json({
      purchases: purchases.map((p) => {
        let items: unknown[] = [];
        try {
          items = JSON.parse(p.itemsJson || "[]");
        } catch {
          items = [];
        }
        return {
          id: p.id,
          supplierName: p.supplierName,
          supplierTaxId: p.supplierTaxId,
          invoiceNumber: p.invoiceNumber,
          clave: p.clave,
          issueDate: p.issueDate,
          currency: p.currency,
          subtotal: p.subtotal,
          taxTotal: p.taxTotal,
          total: p.total,
          acceptanceStatus: p.acceptanceStatus,
          xmlFilename: p.xmlFilename,
          stockApplied: p.stockApplied,
          notes: p.notes,
          createdBy: p.user?.name || "Usuario",
          createdAt: p.createdAt,
          items,
        };
      }),
      summary: {
        count: purchases.length,
        acceptedTotalCrc,
        ivaCreditCrc,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const denied = assertPlanFeature(session, "SUPPLIER_XML_IMPORT");
    if (denied) return denied;

    const body = await request.json();
    const parsed = createPurchaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de compra inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const parsedDate = d.issueDate ? new Date(d.issueDate) : new Date();
    const issueDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const shouldApplyStock =
      Boolean(d.applyStockToCatalog) && d.acceptanceStatus !== "REJECTED";

    const result = await prisma.$transaction(async (tx) => {
      let stockUpdatedCount = 0;

      if (shouldApplyStock) {
        for (const item of d.items) {
          if (!item.productId) continue;
          const dbProd = await tx.product.findFirst({
            where: { id: item.productId, tenantId: session.tenantId, isActive: true },
          });
          if (!dbProd) continue;
          await tx.product.update({
            where: { id: dbProd.id },
            data: {
              stock: { increment: item.quantity },
              ...(item.unitPrice > 0 ? { cost: round2(item.unitPrice) } : {}),
            },
          });
          await tx.inventoryMovement.create({
            data: {
              tenantId: session.tenantId,
              productId: dbProd.id,
              userId: session.userId,
              type: "RESTOCK",
              referenceType: "PURCHASE",
              referenceId: d.invoiceNumber || d.clave || d.supplierName,
              quantityDelta: item.quantity,
              unitCost: item.unitPrice > 0 ? round2(item.unitPrice) : dbProd.cost,
              note: `Compra XML ${d.invoiceNumber || d.supplierName}`,
            },
          });
          stockUpdatedCount += 1;
        }
      }

      const purchase = await tx.supplierPurchase.create({
        data: {
          tenantId: session.tenantId,
          userId: session.userId,
          supplierName: d.supplierName,
          supplierTaxId: d.supplierTaxId,
          invoiceNumber: d.invoiceNumber,
          clave: d.clave,
          issueDate,
          currency: d.currency,
          subtotal: round2(d.subtotal),
          taxTotal: round2(d.taxTotal),
          total: round2(d.total),
          acceptanceStatus: d.acceptanceStatus,
          xmlFilename: d.xmlFilename,
          xmlPayload: d.xmlPayload.slice(0, 120000),
          itemsJson: JSON.stringify(d.items),
          stockApplied: stockUpdatedCount > 0,
          notes: d.notes,
        },
      });

      return { purchase, stockUpdatedCount };
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "PURCHASE_RECORDED",
      entityType: "PURCHASE",
      entityId: result.purchase.id,
      summary: `Registró compra ${d.acceptanceStatus} de ${d.supplierName} (${d.invoiceNumber || "sin consecutivo"}) por ₡${round2(d.total)}${result.stockUpdatedCount > 0 ? ` · ${result.stockUpdatedCount} producto(s) abastecidos` : ""}`,
      severity: d.acceptanceStatus === "REJECTED" ? "WARN" : "INFO",
      amountCrc: round2(d.total),
      after: {
        acceptanceStatus: d.acceptanceStatus,
        taxTotal: round2(d.taxTotal),
        stockUpdatedCount: result.stockUpdatedCount,
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
