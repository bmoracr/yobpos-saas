import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { round2 } from "@/lib/format";
import { buildHaciendaXmlV44, generateClaveCR, generateConsecutive } from "@/lib/hacienda";
import { trackServerEvent } from "@/lib/telemetry";
import { recordAuditLog } from "@/lib/audit";

const creditNoteSchema = z.object({
  reason: z.string().trim().min(3, "Indique el motivo de la Nota de Crédito."),
  items: z
    .array(
      z.object({
        saleItemId: z.string().min(1),
        quantity: z.number().positive("La cantidad a devolver debe ser mayor a 0."),
      })
    )
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const denied = assertPlanFeature(session, "CREDIT_NOTES");
    if (denied) return denied;
    const { id } = await context.params;
    const body = await request.json();
    const parsed = creditNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Motivo inválido." },
        { status: 400 }
      );
    }

    const sale = await prisma.sale.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        items: true,
        payments: true,
      },
    });

    if (!sale) {
      return NextResponse.json({ error: "Venta no encontrada." }, { status: 404 });
    }

    if (sale.status === "REFUNDED") {
      return NextResponse.json(
        { error: "Este comprobante ya fue anulado completamente con Nota de Crédito." },
        { status: 409 }
      );
    }

    const itemById = new Map(sale.items.map((it) => [it.id, it]));
    const requestedMap = new Map<string, number>();

    if (parsed.data.items !== undefined) {
      if (parsed.data.items.length === 0) {
        return NextResponse.json(
          { error: "Seleccione al menos un artículo para devolver." },
          { status: 400 }
        );
      }
      for (const reqItem of parsed.data.items) {
        const dbItem = itemById.get(reqItem.saleItemId);
        if (!dbItem) {
          return NextResponse.json(
            { error: "Uno de los artículos seleccionados no pertenece a esta venta." },
            { status: 400 }
          );
        }
        const prevQty = requestedMap.get(dbItem.id) || 0;
        const nextReqQty = round2(prevQty + reqItem.quantity);
        const remaining = round2(dbItem.quantity - dbItem.returnedQty);
        if (nextReqQty > remaining + 0.0001) {
          return NextResponse.json(
            {
              error: `Cantidad a devolver (${nextReqQty}) supera el saldo disponible (${remaining}) para ${dbItem.productName}.`,
            },
            { status: 400 }
          );
        }
        requestedMap.set(dbItem.id, nextReqQty);
      }
    } else {
      for (const dbItem of sale.items) {
        const remaining = round2(dbItem.quantity - dbItem.returnedQty);
        if (remaining > 0) {
          requestedMap.set(dbItem.id, remaining);
        }
      }
    }

    if (requestedMap.size === 0) {
      return NextResponse.json(
        { error: "No quedan unidades pendientes por devolver en este comprobante." },
        { status: 409 }
      );
    }

    const returnLines = Array.from(requestedMap.entries()).map(([saleItemId, qty]) => {
      const dbItem = itemById.get(saleItemId)!;
      const ratio = dbItem.quantity > 0 ? qty / dbItem.quantity : 1;
      const netAmount = round2(dbItem.netAmount * ratio);
      const taxAmount = round2(dbItem.taxAmount * ratio);
      const lineTotal = round2(dbItem.lineTotal * ratio);
      const discount = round2(dbItem.discount * ratio);
      return {
        dbItem,
        quantity: round2(qty),
        netAmount,
        taxAmount,
        lineTotal,
        discount,
      };
    });

    const ncSubtotal = round2(returnLines.reduce((s, l) => s + l.netAmount, 0));
    const ncDiscountTotal = round2(returnLines.reduce((s, l) => s + l.discount, 0));
    const ncTaxTotal = round2(returnLines.reduce((s, l) => s + l.taxAmount, 0));
    const ncTotal = round2(returnLines.reduce((s, l) => s + l.lineTotal, 0));

    const allItemsReturned = sale.items.every((it) => {
      const returningNow = requestedMap.get(it.id) || 0;
      return round2(it.returnedQty + returningNow) >= round2(it.quantity) - 0.0001;
    });
    const isPartial =
      round2(sale.total - ncTotal) > 0.01 || parsed.data.items !== undefined && !allItemsReturned;
    const nextSaleStatus = allItemsReturned ? "REFUNDED" : "PARTIALLY_REFUNDED";

    const issueDate = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const updatedTenant = await tx.tenant.update({
        where: { id: session.tenantId },
        data: { nextNcSeq: { increment: 1 } },
      });

      const seqNumber = updatedTenant.nextNcSeq - 1;
      const consecutive = generateConsecutive(
        updatedTenant.branchCode,
        updatedTenant.terminalCode,
        "03",
        seqNumber
      );
      const clave = generateClaveCR(updatedTenant.taxId, consecutive, issueDate);

      const xmlPayload = buildHaciendaXmlV44({
        docKind: "NC",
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
        receiver: sale.customerTaxId
          ? {
              name: sale.customerName,
              idType: sale.customerIdType || "01",
              taxId: sale.customerTaxId,
              email: sale.customerEmail,
              activityCode: sale.customerActivity,
            }
          : undefined,
        items: returnLines.map((line, idx) => ({
          lineNumber: idx + 1,
          cabysCode: line.dbItem.cabysCode,
          productName: line.dbItem.variantLabel
            ? `${line.dbItem.productName} (${line.dbItem.variantLabel})`
            : line.dbItem.productName,
          unitOfMeasure: line.dbItem.unitOfMeasure,
          quantity: line.quantity,
          unitPricePvp: line.dbItem.unitPrice,
          discount: line.discount,
          ivaRate: line.dbItem.ivaRate,
          ivaTariffCode: line.dbItem.ivaTariffCode,
          netAmount: line.netAmount,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
        })),
        payments: [
          {
            methodCode: sale.payments[0]?.methodCode || "01",
            amountCrc: ncTotal,
          },
        ],
        subtotalNet: ncSubtotal,
        discountTotal: ncDiscountTotal,
        taxTotal: ncTaxTotal,
        total: ncTotal,
        referenceDoc: {
          docTypeCode: sale.docTypeCode,
          clave: sale.clave,
          issueDate: sale.createdAt,
          reason: parsed.data.reason,
        },
      });

      const creditNote = await tx.creditNote.create({
        data: {
          tenantId: session.tenantId,
          saleId: sale.id,
          userId: session.userId,
          consecutive,
          clave,
          reason: parsed.data.reason,
          subtotal: ncSubtotal,
          taxTotal: ncTaxTotal,
          total: ncTotal,
          isPartial,
          haciendaStatus:
            updatedTenant.haciendaMode === "LOCAL_SIMULATION"
              ? "SIMULATED_ACCEPTED"
              : "PENDING",
          xmlPayload,
          createdAt: issueDate,
        },
      });

      for (const line of returnLines) {
        if (line.dbItem.variantId) {
          await tx.productVariant.update({
            where: { id: line.dbItem.variantId },
            data: { stock: { increment: line.quantity } },
          });
        }
        const updatedProd = await tx.product.update({
          where: { id: line.dbItem.productId },
          data: { stock: { increment: line.quantity } },
        });
        await tx.saleItem.update({
          where: { id: line.dbItem.id },
          data: { returnedQty: { increment: line.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            tenantId: session.tenantId,
            productId: line.dbItem.productId,
            variantId: line.dbItem.variantId,
            userId: session.userId,
            type: "RETURN",
            referenceType: "CREDIT_NOTE",
            referenceId: creditNote.id,
            quantityDelta: line.quantity,
            unitCost: updatedProd.cost,
            note: `${isPartial ? "Devolución parcial" : "Nota de Crédito"} ${consecutive} (Ref: ${sale.consecutive})`,
          },
        });
      }

      const updatedSale = await tx.sale.update({
        where: { id: sale.id },
        data: { status: nextSaleStatus },
        include: {
          user: { select: { id: true, name: true } },
          items: true,
          payments: true,
          creditNotes: { orderBy: { createdAt: "desc" } },
        },
      });

      return { creditNote, sale: updatedSale };
    });

    await Promise.all([
      trackServerEvent({
        tenantId: session.tenantId,
        userId: session.userId,
        eventType: "FEATURE_USED",
        module: "ventas",
        elementId: isPartial ? "credit_note_partial" : "credit_note_issued",
        path: `/api/sales/${id}/credit-note`,
        metadata: { total: ncTotal, isPartial },
      }),
      recordAuditLog({
        tenantId: session.tenantId,
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: isPartial ? "CREDIT_NOTE_PARTIAL" : "CREDIT_NOTE_FULL",
        entityType: "SALE",
        entityId: sale.id,
        summary: `${isPartial ? "Devolución parcial" : "Anulación total"} ${result.creditNote.consecutive} sobre ${sale.consecutive}: ${parsed.data.reason}`,
        severity: "WARN",
        amountCrc: ncTotal,
        before: { status: sale.status, saleTotal: sale.total },
        after: {
          status: nextSaleStatus,
          creditNoteTotal: ncTotal,
          itemsReturned: returnLines.map((l) => ({
            name: l.dbItem.productName,
            qty: l.quantity,
          })),
        },
      }),
    ]);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
