import { prisma } from "@/lib/prisma";

export const CORE_MODULES = [
  "pos",
  "productos",
  "ventas",
  "caja",
  "cortes",
  "integraciones",
  "dashboard",
  "suscripcion",
  "configuracion",
  "comprobante",
  "registro",
  "landing",
] as const;

export function resolveModuleFromPath(path: string): string {
  const clean = (path || "").split("?")[0].toLowerCase();
  if (clean === "/" || clean === "") return "landing";
  if (clean.startsWith("/registro")) return "registro";
  if (clean.startsWith("/login")) return "login";
  if (clean.startsWith("/comprobante")) return "comprobante";
  if (clean.startsWith("/app/pos")) return "pos";
  if (clean.startsWith("/app/dashboard")) return "dashboard";
  if (clean.startsWith("/app/productos")) return "productos";
  if (clean.startsWith("/app/ventas")) return "ventas";
  if (clean.startsWith("/app/caja")) return "caja";
  if (clean.startsWith("/app/cortes")) return "cortes";
  if (clean.startsWith("/app/integraciones")) return "integraciones";
  if (clean.startsWith("/app/suscripcion")) return "suscripcion";
  if (clean.startsWith("/app/configuracion")) return "configuracion";
  return "other";
}

export interface ServerEventInput {
  tenantId?: string | null;
  userId?: string | null;
  eventType:
    | "PAGE_VIEW"
    | "BUTTON_CLICK"
    | "FEATURE_USED"
    | "API_ERROR"
    | "CLIENT_ERROR"
    | "DEAD_CLICK"
    | "FEATURE_LOCKED";
  module: string;
  elementId?: string;
  path?: string;
  status?: "SUCCESS" | "ERROR" | "NO_EFFECT";
  statusCode?: number | null;
  durationMs?: number | null;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}

export async function trackServerEvent(input: ServerEventInput): Promise<void> {
  try {
    await prisma.productEvent.create({
      data: {
        tenantId: input.tenantId ?? null,
        userId: input.userId ?? null,
        sessionKey: "server",
        eventType: input.eventType,
        module: input.module,
        elementId: (input.elementId || "").slice(0, 120),
        path: (input.path || "").slice(0, 200),
        status: input.status || "SUCCESS",
        statusCode: input.statusCode ?? null,
        durationMs: input.durationMs ?? null,
        errorMessage: (input.errorMessage || "").slice(0, 300),
        metadata: JSON.stringify(input.metadata || {}),
      },
    });
  } catch (err) {
    console.warn("[YOB.POS Telemetry]", err);
  }
}
