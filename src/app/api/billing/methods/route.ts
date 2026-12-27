import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

const createMethodSchema = z.object({
  provider: z.enum(["SINPE_MANUAL", "BANK_TRANSFER", "TILOPAY", "ONVOPAY"]),
  label: z.string().trim().min(2, "Ingrese una etiqueta.").max(80),
  holderName: z.string().trim().max(120).optional().default(""),
  accountMask: z.string().trim().max(40).optional().default(""),
  brand: z.string().trim().max(30).optional().default(""),
  last4: z
    .string()
    .trim()
    .max(4)
    .regex(/^\d{0,4}$/, "Solo se permiten los últimos 4 dígitos.")
    .optional()
    .default(""),
  isDefault: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    const methods = await prisma.tenantPaymentMethod.findMany({
      where: { tenantId: session.tenantId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ methods });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = createMethodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    // Bloquear accidentalmente números de tarjeta completos en accountMask
    if (d.accountMask.replace(/\D/g, "").length >= 13) {
      return NextResponse.json(
        {
          error:
            "Por seguridad nunca ingrese números completos de tarjeta. Indique solo los últimos 4 dígitos.",
        },
        { status: 400 }
      );
    }

    const existingCount = await prisma.tenantPaymentMethod.count({
      where: { tenantId: session.tenantId, isActive: true },
    });
    const makeDefault = d.isDefault || existingCount === 0;

    const method = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.tenantPaymentMethod.updateMany({
          where: { tenantId: session.tenantId },
          data: { isDefault: false },
        });
      }
      return tx.tenantPaymentMethod.create({
        data: {
          tenantId: session.tenantId,
          provider: d.provider,
          label: d.label,
          holderName: d.holderName,
          accountMask: d.accountMask,
          brand: d.brand,
          last4: d.last4,
          isDefault: makeDefault,
          isActive: true,
          supportsAutoRenew: d.provider === "TILOPAY" || d.provider === "ONVOPAY",
        },
      });
    });

    return NextResponse.json({ method }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
