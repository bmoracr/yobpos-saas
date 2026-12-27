import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  requirePlatformSession,
  verifyPassword,
} from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

const patchAdminSchema = z.object({
  platformRole: z
    .enum([
      "PLATFORM_OWNER",
      "GENERAL_ADMIN",
      "FINANCE_ADMIN",
      "TECH_SUPPORT",
      "AUDITOR",
    ])
    .optional(),
  isActive: z.boolean().optional(),
  confirmPassword: z.string().min(1, "Confirme su contraseña actual."),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePlatformSession("ADMINS_MANAGE");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const currentAdmin = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { passwordHash: true },
    });
    const ok = currentAdmin
      ? await verifyPassword(d.confirmPassword, currentAdmin.passwordHash)
      : false;
    if (!ok) {
      return NextResponse.json(
        { error: "Contraseña de confirmación incorrecta." },
        { status: 403 }
      );
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    const isTargetOwner =
      target.platformRole === "PLATFORM_OWNER" ||
      (target.role === "SUPER_ADMIN" && !target.platformRole);

    const demotingOwner =
      isTargetOwner &&
      ((d.platformRole && d.platformRole !== "PLATFORM_OWNER") ||
        d.isActive === false);

    if (demotingOwner) {
      const ownersCount = await prisma.user.count({
        where: {
          isActive: true,
          OR: [
            { platformRole: "PLATFORM_OWNER" },
            { role: "SUPER_ADMIN", platformRole: null },
          ],
        },
      });
      if (ownersCount <= 1) {
        return NextResponse.json(
          {
            error:
              "Por seguridad no puede degradar ni desactivar al último Propietario de Plataforma activo.",
          },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(d.platformRole !== undefined ? { platformRole: d.platformRole } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        platformRole: true,
        isActive: true,
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_ADMIN_UPDATED",
      module: "admins",
      entityType: "User",
      entityId: updated.id,
      summary: `Permisos de "${updated.name}" actualizados (${updated.platformRole}, activo: ${updated.isActive}).`,
      before: { platformRole: target.platformRole, isActive: target.isActive },
      after: { platformRole: updated.platformRole, isActive: updated.isActive },
      severity: "CRITICAL",
    });

    return NextResponse.json({ operationId, admin: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
