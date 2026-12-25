import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  createSessionToken,
  requireSession,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getDefaultRouteForRole } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const pinSwitchSchema = z.object({
  pin: z.string().trim().regex(/^\d{4}$/, "Ingrese un PIN numérico de exactamente 4 dígitos."),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();
    const parsed = pinSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "PIN inválido." },
        { status: 400 }
      );
    }

    const candidates = await prisma.user.findMany({
      where: {
        tenantId: session.tenantId,
        isActive: true,
        pinHash: { not: "" },
      },
    });

    let matchedUser: (typeof candidates)[number] | null = null;
    for (const cand of candidates) {
      const ok = await verifyPassword(parsed.data.pin, cand.pinHash);
      if (ok) {
        matchedUser = cand;
        break;
      }
    }

    if (!matchedUser) {
      return NextResponse.json(
        { error: "PIN no reconocido para ningún usuario activo de este comercio." },
        { status: 401 }
      );
    }

    const token = await createSessionToken({
      userId: matchedUser.id,
      tenantId: matchedUser.tenantId,
      role: matchedUser.role,
      email: matchedUser.email || matchedUser.username || "",
    });
    await setSessionCookie(token);

    if (matchedUser.id !== session.userId) {
      await recordAuditLog({
        tenantId: session.tenantId,
        userId: matchedUser.id,
        userName: matchedUser.name,
        userRole: matchedUser.role,
        action: "PIN_SWITCH",
        entityType: "USER",
        entityId: matchedUser.id,
        summary: `Cambio rápido de operador por PIN: ${session.name} → ${matchedUser.name}`,
        severity: "INFO",
      });
    }

    return NextResponse.json({
      user: {
        id: matchedUser.id,
        name: matchedUser.name,
        username: matchedUser.username || "",
        email: matchedUser.email || "",
        role: matchedUser.role,
      },
      defaultRoute: getDefaultRouteForRole(matchedUser.role),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
