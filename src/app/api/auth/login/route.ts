import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  createSessionToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { GOOGLE_OAUTH_ONLY_PASSWORD_SENTINEL } from "@/lib/google-oauth";
import {
  getBlockedLoginMessage,
  isPlatformAdmin,
  isTenantOperationallyBlocked,
} from "@/lib/platform-rbac";

const loginSchema = z.object({
  identifier: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  password: z.string().min(1, "Ingrese su contraseña."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const rawIdentifier = (parsed.data.identifier || parsed.data.email || "")
      .trim()
      .toLowerCase();
    if (!rawIdentifier) {
      return NextResponse.json(
        { error: "Ingrese su usuario o correo electrónico." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: rawIdentifier }, { username: rawIdentifier }],
      },
      include: { tenant: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Credenciales inválidas o usuario desactivado." },
        { status: 401 }
      );
    }

    if (user.passwordHash === GOOGLE_OAUTH_ONLY_PASSWORD_SENTINEL) {
      return NextResponse.json(
        {
          error:
            "Esta cuenta fue creada con Google (Gmail). Ingresa usando el botón 'Continuar con Google'.",
        },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 }
      );
    }

    if (
      !isPlatformAdmin(user) &&
      isTenantOperationallyBlocked(user.tenant.operationalStatus)
    ) {
      return NextResponse.json(
        {
          error: getBlockedLoginMessage(
            user.tenant.operationalStatus,
            user.tenant.suspendedReason
          ),
          code: `TENANT_${user.tenant.operationalStatus}`,
        },
        { status: 403 }
      );
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: { lastActivityAt: new Date() },
    }).catch(() => undefined);

    const token = await createSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email || user.username || "",
    });
    await setSessionCookie(token);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email || "",
        username: user.username || "",
        role: user.role,
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        businessType: user.tenant.businessType,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
