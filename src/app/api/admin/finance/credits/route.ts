import { NextResponse } from "next/server";
import { z } from "zod";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import {
  applyManualCreditAdjustment,
  BillingError,
} from "@/lib/billing-service";

const adjustSchema = z.object({
  tenantId: z.string().min(1, "Seleccione un comercio."),
  amountCrc: z.number().refine((v) => v !== 0, "El monto no puede ser 0."),
  documentType: z
    .enum([
      "COMMERCIAL_CREDIT",
      "CREDIT_NOTE",
      "DEBIT_NOTE",
      "INTERNAL_ADJUSTMENT",
    ])
    .default("COMMERCIAL_CREDIT"),
  description: z
    .string()
    .trim()
    .min(5, "Indique el motivo del ajuste financiero.")
    .max(300),
});

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("FINANCE_ADJUSTMENTS");
    const body = await request.json();
    const parsed = adjustSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const result = await applyManualCreditAdjustment({
      tenantId: parsed.data.tenantId,
      amountCrc: parsed.data.amountCrc,
      documentType: parsed.data.documentType,
      description: parsed.data.description,
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
    });

    return NextResponse.json(result, { status: 201 });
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
