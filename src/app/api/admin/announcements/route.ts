import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

const createSchema = z.object({
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(500),
  severity: z.enum(["INFO", "WARN", "CRITICAL"]).default("INFO"),
  targetTenantId: z.string().optional().nullable(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
});

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("PLATFORM_SETTINGS_MANAGE");
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const announcement = await prisma.platformAnnouncement.create({
      data: {
        title: parsed.data.title,
        message: parsed.data.message,
        severity: parsed.data.severity,
        targetTenantId: parsed.data.targetTenantId || null,
        isActive: true,
        createdByName: session.name,
      },
    });

    await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_SETTING_UPDATED",
      module: "settings",
      targetTenantId: announcement.targetTenantId,
      entityType: "PlatformAnnouncement",
      entityId: announcement.id,
      summary: `Anuncio publicado: "${announcement.title}".`,
      severity: "INFO",
    });

    return NextResponse.json({ announcement }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePlatformSession("PLATFORM_SETTINGS_MANAGE");
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const announcement = await prisma.platformAnnouncement.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
    });

    await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_SETTING_UPDATED",
      module: "settings",
      entityType: "PlatformAnnouncement",
      entityId: announcement.id,
      summary: `Anuncio "${announcement.title}" ${announcement.isActive ? "activado" : "desactivado"}.`,
      severity: "INFO",
    });

    return NextResponse.json({ announcement });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requirePlatformSession("PLATFORM_SETTINGS_MANAGE");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ error: "ID requerido." }, { status: 400 });
    }
    await prisma.platformAnnouncement.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
