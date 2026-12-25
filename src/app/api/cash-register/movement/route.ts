import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const movementSchema = z.object({
  type: z.enum(["IN", "OUT"]),
  amount: z.number().positive("El monto debe ser mayor a 0."),
  reason: z.string().trim().min(2, "Indique el motivo del movimiento."),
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

    const openShift = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
    });
    if (!openShift) {
      return NextResponse.json(
        { error: "No hay una caja abierta actualmente." },
        { status: 400 }
      );
    }

    const amount = round2(parsed.data.amount);

    await prisma.cashMovement.create({
      data: {
        tenantId: session.tenantId,
        sessionId: openShift.id,
        userId: session.userId,
        type: parsed.data.type,
        category: "MANUAL",
        methodCode: "01",
        amount,
        reason: parsed.data.reason,
      },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "CASH_MOVEMENT",
      entityType: "CASH",
      entityId: openShift.id,
      summary: `${parsed.data.type === "OUT" ? "Retiro de efectivo" : "Ingreso autorizado"} de ₡${amount}: ${parsed.data.reason}`,
      severity: parsed.data.type === "OUT" ? "WARN" : "INFO",
      amountCrc: amount,
      after: {
        type: parsed.data.type,
        category: "MANUAL",
        amount,
        reason: parsed.data.reason,
      },
    });

    const activeShift = await getCashSessionSummary(openShift.id, session.tenantId);
    return NextResponse.json({ activeShift }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
