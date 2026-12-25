import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { getCashSessionSummary } from "@/lib/cash-register-calc";

// Endpoint estrictamente de solo lectura: los cortes cerrados no admiten modificación.
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const { id } = await context.params;

    const summary = await getCashSessionSummary(id, session.tenantId);
    if (!summary) {
      return NextResponse.json(
        { error: "Corte de caja no encontrado." },
        { status: 404 }
      );
    }

    const sales = await prisma.sale.findMany({
      where: { tenantId: session.tenantId, sessionId: id },
      select: {
        id: true,
        consecutive: true,
        docType: true,
        customerName: true,
        total: true,
        status: true,
        createdAt: true,
        payments: {
          select: {
            id: true,
            methodCode: true,
            methodLabel: true,
            amountCrc: true,
            reference: true,
          },
        },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      cut: summary,
      sales,
      immutable: summary.status === "CLOSED",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
