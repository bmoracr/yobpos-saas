import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  hashPassword,
  requirePlatformSession,
  verifyPassword,
} from "@/lib/auth";
import {
  PLATFORM_ROLE_META,
  PLATFORM_ROLE_PERMISSIONS,
} from "@/lib/platform-rbac";
import { recordPlatformAudit } from "@/lib/platform-audit";

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(100),
  platformRole: z.enum([
    "PLATFORM_OWNER",
    "GENERAL_ADMIN",
    "FINANCE_ADMIN",
    "TECH_SUPPORT",
    "AUDITOR",
  ]),
  confirmPassword: z.string().min(1, "Confirme su contraseña actual de Propietario."),
});

export async function GET() {
  try {
    await requirePlatformSession("ADMINS_MANAGE");

    const admins = await prisma.user.findMany({
      where: {
        OR: [{ role: "SUPER_ADMIN" }, { platformRole: { not: null } }],
      },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        role: true,
        platformRole: true,
        isActive: true,
        createdAt: true,
        tenant: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      admins: admins.map((a) => ({
        ...a,
        effectivePlatformRole: a.platformRole || "PLATFORM_OWNER",
      })),
      rolesMeta: PLATFORM_ROLE_META,
      rolesPermissions: PLATFORM_ROLE_PERMISSIONS,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("ADMINS_MANAGE");
    const body = await request.json();
    const parsed = createAdminSchema.safeParse(body);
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

    const emailLower = d.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: emailLower } });

    if (existing) {
      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: { platformRole: d.platformRole, isActive: true },
        select: { id: true, name: true, email: true, platformRole: true, isActive: true },
      });

      const operationId = await recordPlatformAudit({
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.platformRole,
        action: "PLATFORM_ADMIN_UPDATED",
        module: "admins",
        entityType: "User",
        entityId: updated.id,
        summary: `Rol de plataforma "${d.platformRole}" asignado a usuario existente "${updated.email}".`,
        after: { platformRole: d.platformRole },
        severity: "CRITICAL",
      });

      return NextResponse.json({ operationId, admin: updated });
    }

    const passwordHash = await hashPassword(d.password);
    const created = await prisma.user.create({
      data: {
        tenantId: session.homeTenantId,
        name: d.name,
        email: emailLower,
        username: `${emailLower.split("@")[0]}_adm_${Date.now().toString().slice(-3)}`,
        passwordHash,
        role: d.platformRole === "PLATFORM_OWNER" ? "SUPER_ADMIN" : "MANAGER",
        platformRole: d.platformRole,
        isActive: true,
      },
      select: { id: true, name: true, email: true, platformRole: true, isActive: true },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_ADMIN_UPDATED",
      module: "admins",
      entityType: "User",
      entityId: created.id,
      summary: `Administrador de plataforma "${created.name}" (${d.platformRole}) creado.`,
      after: { email: emailLower, platformRole: d.platformRole },
      severity: "CRITICAL",
    });

    return NextResponse.json({ operationId, admin: created }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
