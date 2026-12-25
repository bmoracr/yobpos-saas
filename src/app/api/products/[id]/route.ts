import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { recordAuditLog } from "@/lib/audit";
import { getTariffCodeForIvaRate } from "@/lib/constants";
import { round2 } from "@/lib/format";

const variantPatchSchema = z.object({
  id: z.string().optional(),
  size: z.string().trim().min(1),
  color: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  barcode: z.string().trim().optional().default(""),
  priceOverride: z.number().positive().nullable().optional(),
  stock: z.number().min(0).default(0),
  minStock: z.number().min(0).default(3),
  isActive: z.boolean().optional().default(true),
});

const patchProductSchema = z.object({
  categoryId: z.string().nullable().optional(),
  name: z.string().trim().min(2).optional(),
  description: z.string().trim().optional(),
  sku: z.string().trim().min(1).optional(),
  barcode: z.string().trim().optional(),
  cabysCode: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "El código CABYS debe tener 13 dígitos.")
    .optional(),
  ivaRate: z
    .number()
    .refine((v) => [0, 1, 2, 4, 8, 13].includes(v))
    .optional(),
  unitOfMeasure: z.enum(["Unid", "kg", "g", "L"]).optional(),
  allowDecimalQty: z.boolean().optional(),
  hasVariants: z.boolean().optional(),
  price: z.number().positive().optional(),
  cost: z.number().min(0).optional(),
  stock: z.number().min(0).optional(),
  minStock: z.number().min(0).optional(),
  variants: z.array(variantPatchSchema).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existing = await prisma.product.findFirst({
      where: { id, tenantId: session.tenantId, isActive: true },
      include: { variants: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    }

    const data = parsed.data;
    const enablesVariants = !existing.hasVariants && data.hasVariants === true;
    const enablesDecimal = !existing.allowDecimalQty && data.allowDecimalQty === true;
    const enablesBulkUnit =
      data.unitOfMeasure !== undefined &&
      data.unitOfMeasure !== "Unid" &&
      data.unitOfMeasure !== existing.unitOfMeasure;

    if (enablesVariants || enablesDecimal || enablesBulkUnit) {
      const denied = assertPlanFeature(session, "PRODUCT_VARIANTS_BULK");
      if (denied) return denied;
    }
    if (data.categoryId) {
      const cat = await prisma.category.findFirst({
        where: { id: data.categoryId, tenantId: session.tenantId },
      });
      if (!cat) {
        return NextResponse.json({ error: "Categoría inválida." }, { status: 400 });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (data.variants) {
        const keepIds = data.variants.map((v) => v.id).filter(Boolean) as string[];

        await tx.productVariant.updateMany({
          where: {
            productId: existing.id,
            tenantId: session.tenantId,
            id: { notIn: keepIds },
          },
          data: { isActive: false },
        });

        for (const v of data.variants) {
          if (v.id) {
            await tx.productVariant.updateMany({
              where: { id: v.id, productId: existing.id, tenantId: session.tenantId },
              data: {
                size: v.size,
                color: v.color,
                sku: v.sku,
                barcode: v.barcode,
                priceOverride: v.priceOverride ? round2(v.priceOverride) : null,
                stock: v.stock,
                minStock: v.minStock,
                isActive: v.isActive ?? true,
              },
            });
          } else {
            await tx.productVariant.create({
              data: {
                tenantId: session.tenantId,
                productId: existing.id,
                size: v.size,
                color: v.color,
                sku: v.sku,
                barcode: v.barcode,
                priceOverride: v.priceOverride ? round2(v.priceOverride) : null,
                stock: v.stock,
                minStock: v.minStock,
              },
            });
          }
        }
      }

      const activeVariants = await tx.productVariant.findMany({
        where: { productId: existing.id, tenantId: session.tenantId, isActive: true },
      });

      const nextHasVariants = data.hasVariants ?? existing.hasVariants;
      const computedStock = nextHasVariants
        ? round2(activeVariants.reduce((sum, v) => sum + v.stock, 0))
        : data.stock ?? existing.stock;

      const nextIvaRate = data.ivaRate ?? existing.ivaRate;

      return tx.product.update({
        where: { id: existing.id },
        data: {
          categoryId: data.categoryId !== undefined ? data.categoryId : existing.categoryId,
          name: data.name ?? existing.name,
          description: data.description ?? existing.description,
          sku: data.sku ?? existing.sku,
          barcode: data.barcode ?? existing.barcode,
          cabysCode: data.cabysCode ?? existing.cabysCode,
          ivaRate: nextIvaRate,
          ivaTariffCode: getTariffCodeForIvaRate(nextIvaRate),
          unitOfMeasure: data.unitOfMeasure ?? existing.unitOfMeasure,
          allowDecimalQty: data.allowDecimalQty ?? existing.allowDecimalQty,
          hasVariants: nextHasVariants,
          price: data.price !== undefined ? round2(data.price) : existing.price,
          cost: data.cost !== undefined ? round2(data.cost) : existing.cost,
          stock: computedStock,
          minStock: data.minStock ?? existing.minStock,
        },
        include: {
          category: true,
          variants: { where: { isActive: true }, orderBy: [{ size: "asc" }, { color: "asc" }] },
        },
      });
    });

    if (updated.price !== existing.price || updated.cost !== existing.cost) {
      await recordAuditLog({
        tenantId: session.tenantId,
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: "PRICE_CHANGE",
        entityType: "PRODUCT",
        entityId: updated.id,
        summary: `Actualizó precio/costo de ${updated.name}: precio ₡${existing.price} → ₡${updated.price}`,
        severity: updated.price < existing.price ? "WARN" : "INFO",
        amountCrc: round2(Math.abs(updated.price - existing.price)),
        before: { price: existing.price, cost: existing.cost },
        after: { price: updated.price, cost: updated.cost },
      });
    }

    return NextResponse.json({ product: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const { id } = await context.params;

    const existing = await prisma.product.findFirst({
      where: { id, tenantId: session.tenantId, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Producto no encontrado." }, { status: 404 });
    }

    await prisma.product.update({
      where: { id: existing.id },
      data: { isActive: false },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "PRODUCT_DELETED",
      entityType: "PRODUCT",
      entityId: existing.id,
      summary: `Desactivó producto ${existing.name} (SKU: ${existing.sku})`,
      severity: "WARN",
      before: { name: existing.name, sku: existing.sku, stock: existing.stock },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
