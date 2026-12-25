import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { getTariffCodeForIvaRate } from "@/lib/constants";
import { round2 } from "@/lib/format";

const variantInputSchema = z.object({
  id: z.string().optional(),
  size: z.string().trim().min(1, "La talla es requerida."),
  color: z.string().trim().min(1, "El color es requerido."),
  sku: z.string().trim().min(1, "El SKU de variante es requerido."),
  barcode: z.string().trim().optional().default(""),
  priceOverride: z.number().positive().nullable().optional(),
  stock: z.number().min(0).default(0),
  minStock: z.number().min(0).default(3),
});

const createProductSchema = z.object({
  categoryId: z.string().nullable().optional(),
  name: z.string().trim().min(2, "El nombre del producto es requerido."),
  description: z.string().trim().optional().default(""),
  sku: z.string().trim().min(1, "El SKU es requerido."),
  barcode: z.string().trim().optional().default(""),
  cabysCode: z
    .string()
    .trim()
    .regex(/^\d{13}$/, "El código CABYS debe tener exactamente 13 dígitos."),
  ivaRate: z.number().refine((v) => [0, 1, 2, 4, 8, 13].includes(v), {
    message: "Tarifa de IVA inválida para Costa Rica.",
  }),
  unitOfMeasure: z.enum(["Unid", "kg", "g", "L"]).default("Unid"),
  allowDecimalQty: z.boolean().default(false),
  hasVariants: z.boolean().default(false),
  price: z.number().positive("El precio debe ser mayor a 0."),
  cost: z.number().min(0).default(0),
  stock: z.number().min(0).default(0),
  minStock: z.number().min(0).default(5),
  variants: z.array(variantInputSchema).optional().default([]),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER", "INVENTORY"]);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const categoryId = searchParams.get("categoryId") || "";
    const lowStock = searchParams.get("lowStock") === "true";

    const products = await prisma.product.findMany({
      where: {
        tenantId: session.tenantId,
        isActive: true,
        ...(categoryId ? { categoryId } : {}),
      },
      include: {
        category: true,
        variants: {
          where: { isActive: true },
          orderBy: [{ size: "asc" }, { color: "asc" }],
        },
      },
      orderBy: { name: "asc" },
    });

    const filtered = products.filter((p) => {
      if (lowStock) {
        const isLow = p.hasVariants
          ? p.variants.some((v) => v.stock <= v.minStock)
          : p.stock <= p.minStock;
        if (!isLow) return false;
      }
      if (!q) return true;

      const matchesProduct =
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.cabysCode.toLowerCase().includes(q);

      const matchesVariant = p.variants.some(
        (v) =>
          v.sku.toLowerCase().includes(q) ||
          v.barcode.toLowerCase().includes(q) ||
          v.size.toLowerCase().includes(q) ||
          v.color.toLowerCase().includes(q)
      );

      return matchesProduct || matchesVariant;
    });

    return NextResponse.json({ products: filtered });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.hasVariants || data.allowDecimalQty || data.unitOfMeasure !== "Unid") {
      const denied = assertPlanFeature(session, "PRODUCT_VARIANTS_BULK");
      if (denied) return denied;
    }

    if (session.subscription) {
      const currentCount = await prisma.product.count({
        where: { tenantId: session.tenantId, isActive: true },
      });
      if (currentCount >= session.subscription.maxProducts) {
        return NextResponse.json(
          {
            error: `Su plan actual permite hasta ${session.subscription.maxProducts} productos. Actualice su suscripción para agregar más.`,
          },
          { status: 403 }
        );
      }
    }

    if (data.categoryId) {
      const cat = await prisma.category.findFirst({
        where: { id: data.categoryId, tenantId: session.tenantId },
      });
      if (!cat) {
        return NextResponse.json({ error: "Categoría no encontrada." }, { status: 400 });
      }
    }

    if (data.hasVariants && data.variants.length === 0) {
      return NextResponse.json(
        { error: "Agregue al menos una variante de talla y color." },
        { status: 400 }
      );
    }

    const totalStock = data.hasVariants
      ? round2(data.variants.reduce((acc, v) => acc + v.stock, 0))
      : data.stock;

    const tariffCode = getTariffCodeForIvaRate(data.ivaRate);

    const product = await prisma.product.create({
      data: {
        tenantId: session.tenantId,
        categoryId: data.categoryId || null,
        name: data.name,
        description: data.description,
        sku: data.sku,
        barcode: data.barcode,
        cabysCode: data.cabysCode,
        ivaRate: data.ivaRate,
        ivaTariffCode: tariffCode,
        unitOfMeasure: data.unitOfMeasure,
        allowDecimalQty: data.allowDecimalQty || data.unitOfMeasure !== "Unid",
        hasVariants: data.hasVariants,
        price: round2(data.price),
        cost: round2(data.cost),
        stock: totalStock,
        minStock: data.minStock,
        variants: data.hasVariants
          ? {
              create: data.variants.map((v) => ({
                tenantId: session.tenantId,
                size: v.size,
                color: v.color,
                sku: v.sku,
                barcode: v.barcode,
                priceOverride: v.priceOverride ? round2(v.priceOverride) : null,
                stock: v.stock,
                minStock: v.minStock,
              })),
            }
          : undefined,
      },
      include: {
        category: true,
        variants: { where: { isActive: true } },
      },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
