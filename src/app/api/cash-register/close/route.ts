import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const closeSchema = z.object({
  countedCash: z.number().min(0, "El efectivo contado no puede ser negativo."),
  notes: z.string().trim().optional().default(""),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const body = await request.json();
    const parsed = closeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const openShift = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
      include: { user: { select: { name: true } } },
    });
    if (!openShift) {
      return NextResponse.json(
        { error: "No hay un turno de caja abierto para cerrar." },
        { status: 400 }
      );
    }

    const summary = await getCashSessionSummary(openShift.id, session.tenantId);
    if (!summary) {
      return NextResponse.json({ error: "Turno no encontrado." }, { status: 404 });
    }

    const expectedCash = summary.metrics.expectedCash;
    const countedCash = round2(parsed.data.countedCash);
    const difference = round2(countedCash - expectedCash);

    const closedShift = await prisma.cashRegisterSession.update({
      where: { id: openShift.id },
      data: {
        status: "CLOSED",
        closedByUserId: session.userId,
        expectedCash,
        countedCash,
        difference,
        notes: parsed.data.notes,
        closedAt: new Date(),
      },
      include: {
        user: { select: { name: true } },
        closedBy: { select: { name: true } },
      },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "CASH_CLOSE",
      entityType: "CASH",
      entityId: closedShift.id,
      summary:
        difference < 0
          ? `Cerró ${closedShift.registerLabel} (abierta por ${openShift.user.name}) con faltante de ₡${Math.abs(difference)} (esperado ₡${expectedCash}, contado ₡${countedCash})`
          : difference > 0
            ? `Cerró ${closedShift.registerLabel} (abierta por ${openShift.user.name}) con sobrante de ₡${difference} (esperado ₡${expectedCash}, contado ₡${countedCash})`
            : `Cerró ${closedShift.registerLabel} (abierta por ${openShift.user.name}) cuadrado exacto (₡${countedCash})`,
      severity: difference < -500 ? "ALERT" : difference !== 0 ? "WARN" : "INFO",
      amountCrc: difference,
      before: { expectedCash, openedBy: openShift.user.name },
      after: { countedCash, difference, closedBy: session.name },
    });

    return NextResponse.json({ closedShift, summary });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
