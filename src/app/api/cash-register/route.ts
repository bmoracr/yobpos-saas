import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";
import { recordAuditLog } from "@/lib/audit";

const openRegisterSchema = z.object({
  targetUserId: z.string().trim().min(1).optional(),
  openingAmount: z.number().min(0, "El fondo inicial no puede ser negativo."),
  registerLabel: z.string().trim().min(1).max(60).optional(),
  notes: z.string().trim().optional().default(""),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const canViewCuts = canRole(session.role, "CASH_CUTS_VIEW");

    // Cada usuario ve y opera exclusivamente su propia sesión de caja activa.
    const [openRecord, openShiftsCount] = await Promise.all([
      prisma.cashRegisterSession.findFirst({
        where: {
          tenantId: session.tenantId,
          userId: session.userId,
          status: "OPEN",
        },
        orderBy: { openedAt: "desc" },
      }),
      canViewCuts
        ? prisma.cashRegisterSession.count({
            where: { tenantId: session.tenantId, status: "OPEN" },
          })
        : Promise.resolve(0),
    ]);

    const activeShift = openRecord
      ? await getCashSessionSummary(openRecord.id, session.tenantId)
      : null;

    return NextResponse.json({
      activeShift,
      // El historial de cortes cerrados vive exclusivamente en /api/cash-cuts (Supervisor / Dueño).
      history: [],
      openShiftsCount,
      permissions: {
        canOpen: canRole(session.role, "CASH_REGISTER_OPEN"),
        canClose: canRole(session.role, "CASH_REGISTER_CLOSE"),
        canViewCuts,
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

    const targetUserId = parsed.data.targetUserId || session.userId;
    const targetUser = await prisma.user.findFirst({
      where: {
        id: targetUserId,
        tenantId: session.tenantId,
        isActive: true,
      },
      select: { id: true, name: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: "Usuario responsable no encontrado o inactivo." },
        { status: 404 }
      );
    }

    if (!canRole(targetUser.role, "CASH_REGISTER_OPERATE")) {
      return NextResponse.json(
        {
          error: `${targetUser.name} no tiene rol habilitado para operar cajas.`,
        },
        { status: 400 }
      );
    }

    const existingOpen = await prisma.cashRegisterSession.findFirst({
      where: {
        tenantId: session.tenantId,
        userId: targetUser.id,
        status: "OPEN",
      },
      select: { id: true, registerLabel: true },
    });

    if (existingOpen) {
      return NextResponse.json(
        {
          error: `${targetUser.name} ya tiene una caja abierta (${existingOpen.registerLabel}).`,
        },
        { status: 409 }
      );
    }

    const firstName = targetUser.name.split(" ")[0] || targetUser.name;
    const registerLabel = parsed.data.registerLabel || `Caja de ${firstName}`;
    const branchCode = session.tenant.branchCode || "001";
    const openingAmount = round2(parsed.data.openingAmount);

    const created = await prisma.cashRegisterSession.create({
      data: {
        tenantId: session.tenantId,
        userId: targetUser.id,
        openedByUserId: session.userId,
        registerLabel,
        branchCode,
        status: "OPEN",
        openingAmount,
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
      summary:
        targetUser.id === session.userId
          ? `Abrió su propia caja (${registerLabel}, suc. ${branchCode}) con fondo inicial de ₡${openingAmount}`
          : `Abrió ${registerLabel} (suc. ${branchCode}) asignada a ${targetUser.name} con fondo inicial de ₡${openingAmount}`,
      severity: "INFO",
      amountCrc: openingAmount,
      after: {
        responsibleUserId: targetUser.id,
        responsibleUserName: targetUser.name,
        openedByUserId: session.userId,
        openedByName: session.name,
        registerLabel,
        branchCode,
        openingAmount,
      },
    });

    const activeShift = await getCashSessionSummary(created.id, session.tenantId);
    return NextResponse.json({ activeShift }, { status: 201 });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Este usuario ya tiene una caja abierta." },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}
