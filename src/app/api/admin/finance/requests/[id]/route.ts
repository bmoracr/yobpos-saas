import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import {
  approvePaymentRequest,
  BillingError,
  rejectPaymentRequest,
} from "@/lib/billing-service";

const reqActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("IN_REVIEW") }),
  z.object({
    action: z.literal("APPROVE"),
    reactivateTenant: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal("REJECT"),
    rejectionReason: z
      .string()
      .trim()
      .min(3, "Indique el motivo del rechazo.")
      .max(300),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = reqActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Acción inválida." },
        { status: 400 }
      );
    }

    if (parsed.data.action === "IN_REVIEW") {
      const updated = await prisma.billingPaymentRequest.update({
        where: { id },
        data: {
          status: "IN_REVIEW",
          reviewedByUserId: session.userId,
          reviewedByName: session.name,
        },
      });
      return NextResponse.json({ request: updated });
    }

    if (parsed.data.action === "APPROVE") {
      const result = await approvePaymentRequest({
        requestId: id,
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.platformRole,
        reactivateTenant: parsed.data.reactivateTenant,
      });
      return NextResponse.json(result);
    }

    const result = await rejectPaymentRequest({
      requestId: id,
      rejectionReason: parsed.data.rejectionReason,
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      newStatus: "REJECTED",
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
