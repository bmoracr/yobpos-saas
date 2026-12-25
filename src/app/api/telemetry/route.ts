import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { resolveModuleFromPath } from "@/lib/telemetry";

const telemetryEventSchema = z.object({
  eventType: z.enum([
    "PAGE_VIEW",
    "BUTTON_CLICK",
    "FEATURE_USED",
    "API_ERROR",
    "CLIENT_ERROR",
    "DEAD_CLICK",
    "FEATURE_LOCKED",
  ]),
  module: z.string().trim().max(40).optional(),
  elementId: z.string().trim().max(120).optional().default(""),
  path: z.string().trim().max(200).optional().default(""),
  status: z.enum(["SUCCESS", "ERROR", "NO_EFFECT"]).optional().default("SUCCESS"),
  statusCode: z.number().int().min(100).max(599).nullable().optional(),
  durationMs: z.number().int().min(0).max(300000).nullable().optional(),
  errorMessage: z.string().trim().max(300).optional().default(""),
  sessionKey: z.string().trim().max(80).optional().default(""),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const batchSchema = z.object({
  events: z.array(telemetryEventSchema).min(1).max(50),
});

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (!raw) {
      return NextResponse.json({ ok: true, count: 0 });
    }
    const body = JSON.parse(raw);
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Eventos inválidos." },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const session = token ? await verifySessionToken(token) : null;

    // No contaminar analítica comercial cuando el dueño navega en /admin
    const filteredEvents = parsed.data.events.filter(
      (ev) => !ev.path.startsWith("/admin")
    );

    if (filteredEvents.length === 0) {
      return NextResponse.json({ ok: true, count: 0 });
    }

    await prisma.productEvent.createMany({
      data: filteredEvents.map((ev) => ({
        tenantId: session?.tenantId ?? null,
        userId: session?.userId ?? null,
        sessionKey: ev.sessionKey,
        eventType: ev.eventType,
        module: ev.module || resolveModuleFromPath(ev.path),
        elementId: ev.elementId,
        path: ev.path,
        status: ev.status,
        statusCode: ev.statusCode ?? null,
        durationMs: ev.durationMs ?? null,
        errorMessage: ev.errorMessage,
        metadata: JSON.stringify(ev.metadata || {}),
      })),
    });

    return NextResponse.json({ ok: true, count: filteredEvents.length });
  } catch (error) {
    console.warn("[YOB.POS Telemetry Batch]", error);
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
