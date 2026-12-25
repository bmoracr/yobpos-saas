import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER", "ACCOUNTANT"]);
    const { id } = await context.params;

    const sale = await prisma.sale.findFirst({
      where: { id, tenantId: session.tenantId },
      include: {
        user: { select: { id: true, name: true } },
        items: true,
        payments: true,
        creditNotes: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!sale) {
      return NextResponse.json({ error: "Comprobante no encontrado." }, { status: 404 });
    }

    return NextResponse.json({ sale });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
