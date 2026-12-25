import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "ALL").toUpperCase();
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const rawLimit = Number(searchParams.get("limit") || "120");
    const limit = Math.min(250, Math.max(10, Number.isFinite(rawLimit) ? rawLimit : 120));

    const allowedTypes = [
      "SALE",
      "CREDIT_SALE",
      "LAYAWAY",
      "RETURN",
      "RESTOCK",
      "ADJUSTMENT",
      "LOSS",
      "INTERNAL_USE",
    ];

    const [movements, groupedCounts] = await Promise.all([
      prisma.inventoryMovement.findMany({
        where: {
          tenantId: session.tenantId,
          ...(allowedTypes.includes(type) ? { type } : {}),
        },
        include: {
          product: { select: { id: true, name: true, sku: true, unitOfMeasure: true } },
          variant: { select: { id: true, size: true, color: true } },
          user: { select: { id: true, name: true } },
          customer: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      prisma.inventoryMovement.groupBy({
        by: ["type"],
        where: { tenantId: session.tenantId },
        _count: { _all: true },
      }),
    ]);

    const filtered = q
      ? movements.filter(
          (m) =>
            m.product.name.toLowerCase().includes(q) ||
            m.product.sku.toLowerCase().includes(q) ||
            (m.customer?.name || "").toLowerCase().includes(q) ||
            m.user.name.toLowerCase().includes(q) ||
            m.note.toLowerCase().includes(q) ||
            m.referenceId.toLowerCase().includes(q)
        )
      : movements;

    const countsByType: Record<string, number> = {};
    for (const row of groupedCounts) {
      countsByType[row.type] = row._count._all;
    }

    return NextResponse.json({
      movements: filtered,
      countsByType,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
