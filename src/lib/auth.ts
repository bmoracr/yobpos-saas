import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import {
  canPlatformRole,
  isPlatformAdmin,
  isTenantOperationallyBlocked,
  resolvePlatformRole,
  type PlatformPermission,
  type PlatformRole,
} from "./platform-rbac";

export const SESSION_COOKIE_NAME = "yobpos_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "yobpos-local-dev-secret-change-in-production-cr-2026";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export interface SessionJwtPayload {
  userId: string;
  tenantId: string;
  role: string;
  email: string;
}

export async function createSessionToken(payload: SessionJwtPayload): Promise<string> {
  return new SignJWT({
    userId: payload.userId,
    tenantId: payload.tenantId,
    role: payload.role,
    email: payload.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId === "string" &&
      typeof payload.tenantId === "string" &&
      typeof payload.role === "string" &&
      typeof payload.email === "string"
    ) {
      return {
        userId: payload.userId,
        tenantId: payload.tenantId,
        role: payload.role,
        email: payload.email,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7, // 7 días
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const user = await prisma.user.findFirst({
    where: {
      id: decoded.userId,
      tenantId: decoded.tenantId,
      isActive: true,
    },
    include: {
      tenant: {
        include: {
          subscription: true,
        },
      },
    },
  });

  if (!user || !user.tenant) return null;

  const platformRole: PlatformRole | null = resolvePlatformRole(user);

  // Bloqueo operativo real para usuarios de comercio (el equipo de plataforma mantiene acceso)
  if (!platformRole && isTenantOperationallyBlocked(user.tenant.operationalStatus)) {
    return null;
  }

  return {
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    platformRole,
    email: user.email || "",
    username: user.username || "",
    name: user.name,
    tenant: user.tenant,
    subscription: user.tenant.subscription,
  };
}

export type ActiveSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export class AuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function isSuperAdmin(role: string): boolean {
  return role === "SUPER_ADMIN";
}

export async function requireSession(allowedRoles?: string[]): Promise<ActiveSession> {
  const session = await getSession();
  if (!session) {
    throw new AuthError(401, "Sesión no iniciada o expirada. Ingrese nuevamente.");
  }
  if (
    allowedRoles &&
    !isSuperAdmin(session.role) &&
    !isPlatformAdmin({ role: session.role, platformRole: session.platformRole }) &&
    !allowedRoles.includes(session.role)
  ) {
    throw new AuthError(403, "No tiene permisos suficientes para esta operación.");
  }
  return session;
}

export async function requirePlatformSession(
  permission?: PlatformPermission
): Promise<ActiveSession & { platformRole: PlatformRole }> {
  const session = await getSession();
  if (!session) {
    throw new AuthError(401, "Sesión no iniciada o expirada. Ingrese nuevamente.");
  }
  if (!session.platformRole) {
    throw new AuthError(
      403,
      "Esta sección requiere privilegios administrativos de la plataforma."
    );
  }
  if (permission && !canPlatformRole(session.platformRole, permission)) {
    throw new AuthError(
      403,
      "Su rol administrativo no tiene permiso para ejecutar esta acción."
    );
  }
  return session as ActiveSession & { platformRole: PlatformRole };
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[YOB.POS API Error]", error);
  return NextResponse.json(
    { error: "Ocurrió un error interno procesando la solicitud." },
    { status: 500 }
  );
}
