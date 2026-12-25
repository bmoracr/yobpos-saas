import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

const createCategorySchema = z.object({
  name: z.string().trim().min(2, "El nombre de la categoría es requerido."),
  color: z.string().trim().default("#059669"),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER", "INVENTORY"]);
    const categories = await prisma.category.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { products: { where: { isActive: true } } },
        },
      },
    });
    return NextResponse.json({ categories });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const body = await request.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findFirst({
      where: {
        tenantId: session.tenantId,
        name: parsed.data.name,
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una categoría con ese nombre." },
        { status: 409 }
      );
    }

    const category = await prisma.category.create({
      data: {
        tenantId: session.tenantId,
        name: parsed.data.name,
        color: parsed.data.color,
      },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
