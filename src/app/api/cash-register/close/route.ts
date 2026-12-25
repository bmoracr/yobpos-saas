import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const closeSchema = z.object({
  sessionId: z.string().trim().min(1).optional(),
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

    const openShift = parsed.data.sessionId
      ? await prisma.cashRegisterSession.findFirst({
          where: {
            id: parsed.data.sessionId,
            tenantId: session.tenantId,
            status: "OPEN",
          },
          include: {
            user: { select: { id: true, name: true } },
            openedBy: { select: { id: true, name: true } },
          },
        })
      : await prisma.cashRegisterSession.findFirst({
          where: {
            tenantId: session.tenantId,
            userId: session.userId,
            status: "OPEN",
          },
          include: {
            user: { select: { id: true, name: true } },
            openedBy: { select: { id: true, name: true } },
          },
        });

    if (!openShift) {
      return NextResponse.json(
        {
          error: parsed.data.sessionId
            ? "La caja indicada no está abierta o no existe."
            : "No tienes una caja abierta asignada a tu usuario para cerrar.",
        },
        { status: 400 }
      );
    }

    if (
      openShift.userId !== session.userId &&
      !canRole(session.role, "CASH_CUTS_VIEW")
    ) {
      return NextResponse.json(
        { error: "No tienes permisos para cerrar la caja de otro usuario." },
        { status: 403 }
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
        notes: parsed.data.notes || openShift.notes,
        closedAt: new Date(),
      },
      include: {
        user: { select: { id: true, name: true } },
        openedBy: { select: { id: true, name: true } },
        closedBy: { select: { id: true, name: true } },
      },
    });

    const ownerName = openShift.user.name;
    const openerName = openShift.openedBy?.name || ownerName;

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
          ? `Cerró ${closedShift.registerLabel} (resp: ${ownerName}, abrió: ${openerName}) con faltante de ₡${Math.abs(difference)} (esperado ₡${expectedCash}, contado ₡${countedCash})`
          : difference > 0
            ? `Cerró ${closedShift.registerLabel} (resp: ${ownerName}, abrió: ${openerName}) con sobrante de ₡${difference} (esperado ₡${expectedCash}, contado ₡${countedCash})`
            : `Cerró ${closedShift.registerLabel} (resp: ${ownerName}, abrió: ${openerName}) cuadrado exacto (₡${countedCash})`,
      severity: difference < -500 ? "ALERT" : difference !== 0 ? "WARN" : "INFO",
      amountCrc: difference,
      before: { expectedCash, responsibleUser: ownerName, openedBy: openerName },
      after: { countedCash, difference, closedBy: session.name },
    });

    return NextResponse.json({ closedShift, summary });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
