import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";

const stockAdjustSchema = z.object({
  variantId: z.string().nullable().optional(),
  movementType: z.enum(["RESTOCK", "ADJUSTMENT", "LOSS", "INTERNAL_USE"]).optional(),
  delta: z.number().refine((v) => v !== 0, "El ajuste debe ser distinto de 0."),
  note: z.string().trim().optional().default("Ajuste manual de inventario"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = stockAdjustSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const product = await prisma.product.findFirst({
      where: { id, tenantId: session.tenantId, isActive: true },
      include: { variants: { where: { isActive: true } } },
    });

    if (!product) {
      return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    }

    const { variantId, delta, note, movementType } = parsed.data;
    const effectiveType = movementType ?? (delta > 0 ? "RESTOCK" : "ADJUSTMENT");
    const effectiveDelta =
      effectiveType === "LOSS" || effectiveType === "INTERNAL_USE"
        ? -Math.abs(delta)
        : delta;
    const beforeStock = product.hasVariants
      ? product.variants.find((v) => v.id === variantId)?.stock ?? product.stock
      : product.stock;

    const updated = await prisma.$transaction(async (tx) => {
      let nextRecordedStock = product.stock;
      if (product.hasVariants) {
        if (!variantId) {
          throw new Error("VARIANT_REQUIRED");
        }
        const variant = product.variants.find((v) => v.id === variantId);
        if (!variant) {
          throw new Error("VARIANT_NOT_FOUND");
        }
        const nextVarStock = Math.max(0, round2(variant.stock + effectiveDelta));
        nextRecordedStock = nextVarStock;
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { stock: nextVarStock },
        });
        const allVariants = await tx.productVariant.findMany({
          where: { productId: product.id, isActive: true },
        });
        const totalStock = round2(allVariants.reduce((sum, v) => sum + v.stock, 0));
        await tx.product.update({
          where: { id: product.id },
          data: { stock: totalStock },
        });
      } else {
        const nextStock = Math.max(0, round2(product.stock + effectiveDelta));
        nextRecordedStock = nextStock;
        await tx.product.update({
          where: { id: product.id },
          data: { stock: nextStock },
        });
      }

      await tx.inventoryMovement.create({
        data: {
          tenantId: session.tenantId,
          productId: product.id,
          variantId: variantId || null,
          userId: session.userId,
          type: effectiveType,
          referenceType: "MANUAL",
          quantityDelta: effectiveDelta,
          unitCost: product.cost || 0,
          note,
        },
      });

      const fetched = await tx.product.findUnique({
        where: { id: product.id },
        include: {
          category: true,
          variants: { where: { isActive: true }, orderBy: [{ size: "asc" }, { color: "asc" }] },
        },
      });
      return { fetched, nextRecordedStock };
    });

    const lossAmount = round2(Math.abs(effectiveDelta) * (product.cost || 0));
    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action:
        effectiveType === "LOSS" || effectiveType === "INTERNAL_USE"
          ? "STOCK_LOSS"
          : "STOCK_ADJUST",
      entityType: "PRODUCT",
      entityId: product.id,
      summary: `${effectiveType === "LOSS" ? "Merma/dañado" : effectiveType === "INTERNAL_USE" ? "Consumo interno" : effectiveDelta > 0 ? "Ingreso" : "Ajuste"} de ${effectiveDelta > 0 ? "+" : ""}${effectiveDelta} ${product.unitOfMeasure} en ${product.name} (${note})`,
      severity:
        effectiveType === "LOSS" || effectiveDelta < 0 ? "WARN" : "INFO",
      amountCrc: lossAmount,
      before: { stock: beforeStock },
      after: {
        stock: updated.nextRecordedStock,
        delta: effectiveDelta,
        movementType: effectiveType,
      },
    });

    return NextResponse.json({ product: updated.fetched });
  } catch (error) {
    if (error instanceof Error && error.message === "VARIANT_REQUIRED") {
      return NextResponse.json(
        { error: "Seleccione la talla/color específica a ajustar." },
        { status: 400 }
      );
    }
    if (error instanceof Error && error.message === "VARIANT_NOT_FOUND") {
      return NextResponse.json({ error: "Variante no encontrada." }, { status: 404 });
    }
    return apiErrorResponse(error);
  }
}
