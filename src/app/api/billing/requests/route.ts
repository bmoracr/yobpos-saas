import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import {
  BillingError,
  submitBillingPaymentRequest,
} from "@/lib/billing-service";

const createRequestSchema = z.object({
  requestType: z.enum(["RENEWAL", "PLAN_UPGRADE", "MANUAL_PAYMENT"]).default("RENEWAL"),
  planCode: z.string().trim().min(2).max(40),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  paymentMethodId: z.string().optional().nullable(),
  reference: z.string().trim().max(120).optional().default(""),
  receiptNote: z.string().trim().max(400).optional().default(""),
  applyAvailableCredit: z.boolean().optional().default(true),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    const requests = await prisma.billingPaymentRequest.findMany({
      where: { tenantId: session.tenantId },
      include: {
        paymentMethod: {
          select: { label: true, provider: true, accountMask: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    return NextResponse.json({ requests });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const ipAddress =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";

    const result = await submitBillingPaymentRequest({
      tenantId: session.tenantId,
      userId: session.userId,
      idempotencyKey:
        parsed.data.idempotencyKey ||
        `PAY-${session.tenantId}-${crypto.randomUUID()}`,
      requestType: parsed.data.requestType,
      planCode: parsed.data.planCode,
      billingCycle: parsed.data.billingCycle,
      paymentMethodId: parsed.data.paymentMethodId || null,
      reference: parsed.data.reference,
      receiptNote: parsed.data.receiptNote,
      applyAvailableCredit: parsed.data.applyAvailableCredit,
      ipAddress,
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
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
