import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { BillingError, rejectPaymentRequest } from "@/lib/billing-service";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER"]);
    const { id } = await context.params;

    const existing = await prisma.billingPaymentRequest.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Solicitud no encontrada." },
        { status: 404 }
      );
    }

    const result = await rejectPaymentRequest({
      requestId: existing.id,
      rejectionReason: "Cancelada por el propietario del comercio.",
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      newStatus: "CANCELLED",
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BillingError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return apiErrorResponse(error);
  }
}
