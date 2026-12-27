import { jwtVerify } from "jose";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SUPPORT_COOKIE_NAME = "yobpos_support_session";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "yobpos-local-dev-secret-change-in-production-cr-2026";
  return new TextEncoder().encode(secret);
}

export async function proxy(request: NextRequest) {
  const method = request.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) {
    return NextResponse.next();
  }

  const supportToken = request.cookies.get(SUPPORT_COOKIE_NAME)?.value;
  if (!supportToken) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Siempre permitir cerrar soporte, logout y telemetría
  if (
    pathname.startsWith("/api/admin/support") ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/telemetry"
  ) {
    return NextResponse.next();
  }

  try {
    const { payload } = await jwtVerify(supportToken, getSecretKey());
    const mode = payload.mode;

    if (mode === "READ_ONLY") {
      return NextResponse.json(
        {
          error:
            "Modo Soporte en Solo Lectura: no se permiten modificaciones. Cambie a Modo Soporte con escritura o finalice la sesión.",
          code: "SUPPORT_READ_ONLY",
        },
        { status: 403 }
      );
    }

    if (mode === "SUPPORT_WRITE") {
      const sensitiveBlocked =
        pathname.startsWith("/api/integrations/hacienda/certificate") ||
        pathname.startsWith("/api/cash-register/close") ||
        pathname === "/api/subscription" ||
        (method === "DELETE" && pathname.startsWith("/api/users/"));

      if (sensitiveBlocked) {
        return NextResponse.json(
          {
            error:
              "Operación sensible restringida durante Modo Soporte (certificados .p12, cierre de caja, suscripción o eliminación de usuarios).",
            code: "SUPPORT_SENSITIVE_BLOCKED",
          },
          { status: 403 }
        );
      }
    }
  } catch {
    // Token inválido o expirado: permitir continuar (getSession ignorará la cookie)
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
