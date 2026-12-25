import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const openRegisterSchema = z.object({
  openingAmount: z.number().min(0, "El fondo inicial no puede ser negativo."),
  registerLabel: z.string().trim().min(1).max(60).optional().default("Caja Principal"),
  notes: z.string().trim().optional().default(""),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);

    const openRecord = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    });

    const activeShift = openRecord
      ? await getCashSessionSummary(openRecord.id, session.tenantId)
      : null;

    return NextResponse.json({
      activeShift,
      // El historial de cortes cerrados vive exclusivamente en /api/cash-cuts (Supervisor / Dueño).
      history: [],
      permissions: {
        canOpen: canRole(session.role, "CASH_REGISTER_OPEN"),
        canClose: canRole(session.role, "CASH_REGISTER_CLOSE"),
        canViewCuts: canRole(session.role, "CASH_CUTS_VIEW"),
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const body = await request.json();
    const parsed = openRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existingOpen = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
    });
    if (existingOpen) {
      return NextResponse.json(
        { error: "Ya existe un turno de caja abierto para este comercio." },
        { status: 409 }
      );
    }

    const created = await prisma.cashRegisterSession.create({
      data: {
        tenantId: session.tenantId,
        userId: session.userId,
        registerLabel: parsed.data.registerLabel || "Caja Principal",
        branchCode: session.tenant.branchCode || "001",
        status: "OPEN",
        openingAmount: round2(parsed.data.openingAmount),
        notes: parsed.data.notes,
      },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "CASH_OPEN",
      entityType: "CASH",
      entityId: created.id,
      summary: `Abrió ${created.registerLabel} (sucursal ${created.branchCode}) con fondo inicial de ₡${round2(parsed.data.openingAmount)}`,
      severity: "INFO",
      amountCrc: round2(parsed.data.openingAmount),
      after: {
        registerLabel: created.registerLabel,
        branchCode: created.branchCode,
        openingAmount: round2(parsed.data.openingAmount),
      },
    });

    const activeShift = await getCashSessionSummary(created.id, session.tenantId);
    return NextResponse.json({ activeShift }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
