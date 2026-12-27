import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

const markReadSchema = z.object({
  ids: z.array(z.string()).optional(),
  all: z.boolean().optional().default(false),
});

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    const body = await request.json();
    const parsed = markReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }

    if (parsed.data.all) {
      await prisma.billingNotification.updateMany({
        where: { tenantId: session.tenantId, isRead: false },
        data: { isRead: true },
      });
    } else if (parsed.data.ids && parsed.data.ids.length > 0) {
      await prisma.billingNotification.updateMany({
        where: {
          tenantId: session.tenantId,
          id: { in: parsed.data.ids },
        },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
