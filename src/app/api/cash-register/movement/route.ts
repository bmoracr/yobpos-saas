import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const movementSchema = z.object({
  type: z.enum(["IN", "OUT"]),
  amount: z.number().positive("El monto debe ser mayor a 0."),
  reason: z.string().trim().min(2, "Indique el motivo del movimiento."),
  sessionId: z.string().trim().min(1).optional(),
  authorizedOverride: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const body = await request.json();
    const parsed = movementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const targetShift = parsed.data.sessionId
      ? await prisma.cashRegisterSession.findFirst({
          where: {
            id: parsed.data.sessionId,
            tenantId: session.tenantId,
            status: "OPEN",
          },
          include: { user: { select: { id: true, name: true } } },
        })
      : await prisma.cashRegisterSession.findFirst({
          where: {
            tenantId: session.tenantId,
            userId: session.userId,
            status: "OPEN",
          },
          include: { user: { select: { id: true, name: true } } },
        });

    if (!targetShift) {
      return NextResponse.json(
        {
          error: parsed.data.sessionId
            ? "La caja indicada no está abierta."
            : "No tienes una caja abierta asignada a tu usuario.",
        },
        { status: 400 }
      );
    }

    const isOtherUsersBox = targetShift.userId !== session.userId;
    if (isOtherUsersBox) {
      if (
        !canRole(session.role, "CASH_CUTS_VIEW") ||
        !parsed.data.authorizedOverride
      ) {
        return NextResponse.json(
          {
            error:
              "No puedes registrar movimientos en la caja de otro usuario sin autorización administrativa explícita.",
          },
          { status: 403 }
        );
      }
    }

    const amount = round2(parsed.data.amount);

    await prisma.cashMovement.create({
      data: {
        tenantId: session.tenantId,
        sessionId: targetShift.id,
        userId: session.userId,
        type: parsed.data.type,
        category: "MANUAL",
        methodCode: "01",
        amount,
        reason: isOtherUsersBox
          ? `[Autorizado por ${session.name}] ${parsed.data.reason}`
          : parsed.data.reason,
      },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "CASH_MOVEMENT",
      entityType: "CASH",
      entityId: targetShift.id,
      summary: isOtherUsersBox
        ? `[Override admin] ${parsed.data.type === "OUT" ? "Retiro" : "Ingreso"} de ₡${amount} en caja de ${targetShift.user.name}: ${parsed.data.reason}`
        : `${parsed.data.type === "OUT" ? "Retiro de efectivo" : "Ingreso autorizado"} de ₡${amount} en ${targetShift.registerLabel}: ${parsed.data.reason}`,
      severity: isOtherUsersBox || parsed.data.type === "OUT" ? "WARN" : "INFO",
      amountCrc: amount,
      after: {
        type: parsed.data.type,
        category: "MANUAL",
        amount,
        reason: parsed.data.reason,
        responsibleUser: targetShift.user.name,
        authorizedOverride: isOtherUsersBox,
      },
    });

    const activeShift = await getCashSessionSummary(targetShift.id, session.tenantId);
    return NextResponse.json({ activeShift }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
