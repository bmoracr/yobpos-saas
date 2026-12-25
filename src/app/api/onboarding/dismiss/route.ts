import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

export async function POST() {
  try {
    const session = await requireSession(["OWNER"]);
    await prisma.tenant.update({
      where: { id: session.tenantId },
      data: { onboardingDismissed: true },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
