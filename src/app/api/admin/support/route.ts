import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  createSupportToken,
  requirePlatformSession,
  setSupportCookie,
} from "@/lib/auth";
import { canPlatformRole } from "@/lib/platform-rbac";
import { recordPlatformAudit } from "@/lib/platform-audit";

const startSupportSchema = z.object({
  targetTenantId: z.string().min(1, "Seleccione un comercio."),
  mode: z.enum(["READ_ONLY", "SUPPORT_WRITE"]).default("READ_ONLY"),
  reason: z
    .string()
    .trim()
    .min(5, "Indique el motivo del acceso de soporte (mín. 5 caracteres).")
    .max(300),
  durationMinutes: z.number().int().min(10).max(120).default(30),
});

export async function GET() {
  try {
    const session = await requirePlatformSession("SUPPORT_READ");

    const [sessions, tenants, setting] = await Promise.all([
      prisma.supportSession.findMany({
        include: {
          targetTenant: { select: { id: true, name: true, operationalStatus: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.tenant.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          businessType: true,
          operationalStatus: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.platformSetting.findUnique({ where: { id: "global" } }),
    ]);

    let maxMinutes = 60;
    if (setting?.securityPolicyJson) {
      try {
        const parsed = JSON.parse(setting.securityPolicyJson) as {
          supportSessionMaxMinutes?: number;
        };
        if (parsed.supportSessionMaxMinutes && parsed.supportSessionMaxMinutes >= 10) {
          maxMinutes = Math.min(120, parsed.supportSessionMaxMinutes);
        }
      } catch {
        // use default
      }
    }

    // Marcar expiradas vencidas de forma lazy
    const now = new Date();
    const expiredIds = sessions
      .filter((s) => s.status === "ACTIVE" && s.expiresAt <= now)
      .map((s) => s.id);
    if (expiredIds.length > 0) {
      await prisma.supportSession.updateMany({
        where: { id: { in: expiredIds } },
        data: { status: "EXPIRED", endedAt: now },
      });
    }

    return NextResponse.json({
      activeSupport: session.supportContext,
      sessions: sessions.map((s) => ({
        ...s,
        status: expiredIds.includes(s.id) ? "EXPIRED" : s.status,
      })),
      tenants,
      maxDurationMinutes: maxMinutes,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("SUPPORT_READ");
    const body = await request.json();
    const parsed = startSupportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (
      d.mode === "SUPPORT_WRITE" &&
      !canPlatformRole(session.platformRole, "SUPPORT_WRITE")
    ) {
      return NextResponse.json(
        {
          error:
            "Su rol administrativo solo permite Modo Consulta (solo lectura).",
        },
        { status: 403 }
      );
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: d.targetTenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      return NextResponse.json({ error: "Comercio no encontrado." }, { status: 404 });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + d.durationMinutes * 60 * 1000);

    // Cerrar cualquier sesión previa abierta de este administrador
    await prisma.supportSession.updateMany({
      where: { adminUserId: session.userId, status: "ACTIVE" },
      data: { status: "ENDED", endedAt: now },
    });

    const created = await prisma.supportSession.create({
      data: {
        adminUserId: session.userId,
        adminName: session.name,
        targetTenantId: tenant.id,
        mode: d.mode,
        reason: d.reason,
        status: "ACTIVE",
        startedAt: now,
        expiresAt,
      },
    });

    const token = await createSupportToken(
      {
        supportSessionId: created.id,
        adminUserId: session.userId,
        targetTenantId: tenant.id,
        mode: d.mode,
      },
      d.durationMinutes
    );
    await setSupportCookie(token, d.durationMinutes);

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "SUPPORT_SESSION_STARTED",
      module: "support",
      targetTenantId: tenant.id,
      targetTenantName: tenant.name,
      entityType: "SupportSession",
      entityId: created.id,
      summary: `Inicio de acceso temporal (${d.mode}) a "${tenant.name}" por ${d.durationMinutes} min. Motivo: ${d.reason}`,
      after: {
        mode: d.mode,
        durationMinutes: d.durationMinutes,
        expiresAt: expiresAt.toISOString(),
      },
      severity: d.mode === "SUPPORT_WRITE" ? "CRITICAL" : "WARN",
    });

    return NextResponse.json({
      operationId,
      session: created,
      redirectTo: "/app/dashboard",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
