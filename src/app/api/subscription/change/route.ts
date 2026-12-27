import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { BillingError, executePlanChange } from "@/lib/billing-service";

const changeSchema = z.object({
  targetPlanCode: z.string().trim().min(2).max(40),
  targetBillingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  paymentMethodId: z.string().optional().nullable(),
  reference: z.string().trim().max(120).optional().default(""),
  applyAvailableCredit: z.boolean().optional().default(true),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = changeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";

    const result = await executePlanChange({
      tenantId: session.tenantId,
      userId: session.userId,
      actorName: session.name,
      targetPlanCode: parsed.data.targetPlanCode,
      targetBillingCycle: parsed.data.targetBillingCycle,
      paymentMethodId: parsed.data.paymentMethodId || null,
      reference: parsed.data.reference,
      applyAvailableCredit: parsed.data.applyAvailableCredit,
      idempotencyKey:
        parsed.data.idempotencyKey || `CHG-${session.tenantId}-${crypto.randomUUID()}`,
      ipAddress,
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
