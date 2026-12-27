import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  clearSupportCookie,
  requirePlatformSession,
} from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("SUPPORT_READ");
    let targetSessionId = session.supportContext?.sessionId || "";

    try {
      const body = await request.json();
      if (body && typeof body.sessionId === "string" && body.sessionId.trim()) {
        targetSessionId = body.sessionId.trim();
      }
    } catch {
      // body optional
    }

    if (targetSessionId) {
      const row = await prisma.supportSession.findUnique({
        where: { id: targetSessionId },
        include: { targetTenant: { select: { name: true } } },
      });
      if (row && row.status === "ACTIVE") {
        await prisma.supportSession.update({
          where: { id: row.id },
          data: { status: "ENDED", endedAt: new Date() },
        });
        await recordPlatformAudit({
          actorUserId: session.userId,
          actorName: session.name,
          actorRole: session.platformRole,
          action: "SUPPORT_SESSION_ENDED",
          module: "support",
          targetTenantId: row.targetTenantId,
          targetTenantName: row.targetTenant.name,
          entityType: "SupportSession",
          entityId: row.id,
          summary: `Sesión de soporte (${row.mode}) finalizada para "${row.targetTenant.name}".`,
          severity: "INFO",
        });
      }
    }

    if (
      !targetSessionId ||
      session.supportContext?.sessionId === targetSessionId
    ) {
      await clearSupportCookie();
    }

    return NextResponse.json({ ended: true, redirectTo: "/admin/soporte" });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
