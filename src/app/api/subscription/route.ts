import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { getSaasPlan } from "@/lib/constants";
import { ensurePlatformDefaults } from "@/lib/platform-audit";

const updateSubscriptionSchema = z.object({
  planCode: z.string().trim().min(2).max(40),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  paymentProvider: z.enum(["TILOPAY", "ONVOPAY", "SINPE_MANUAL"]),
  simulatePayment: z.boolean().optional(),
  sinpeReference: z.string().trim().max(120).optional().default(""),
  receiptNote: z.string().trim().max(300).optional().default(""),
  preferenceOnly: z.boolean().optional().default(false),
});

function buildInvoiceNumber(): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `INV-${ym}-${rand}`;
}

export async function GET() {
  try {
    const session = await requireSession(["OWNER"]);
    await ensurePlatformDefaults();

    const [activeUsers, activeProducts, payments, plans] = await Promise.all([
      prisma.user.count({
        where: {
          tenantId: session.tenantId,
          isActive: true,
          role: { not: "ACCOUNTANT" },
        },
      }),
      prisma.product.count({
        where: { tenantId: session.tenantId, isActive: true },
      }),
      prisma.subscriptionPayment.findMany({
        where: { tenantId: session.tenantId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.subscriptionPlan.findMany({
        where: { isArchived: false, isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    return NextResponse.json({
      subscription: session.subscription,
      usage: {
        users: activeUsers,
        products: activeProducts,
      },
      payments,
      plans: plans.map((p) => ({
        ...p,
        features: (() => {
          try {
            return JSON.parse(p.featuresJson) as string[];
          } catch {
            return [];
          }
        })(),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    await ensurePlatformDefaults();

    const body = await request.json();
    const parsed = updateSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const dbPlan = await prisma.subscriptionPlan.findUnique({
      where: { code: parsed.data.planCode },
    });
    const fallbackPlan = getSaasPlan(parsed.data.planCode);
    const planCode = dbPlan?.code || fallbackPlan.code;
    const priceCrc =
      parsed.data.billingCycle === "ANNUAL"
        ? dbPlan?.annualPriceCrc ?? fallbackPlan.annualPriceCrc
        : dbPlan?.monthlyPriceCrc ?? fallbackPlan.monthlyPriceCrc;

    const currentSub = session.subscription;

    // Solo actualizar preferencia de método de cobro sin reportar pago
    if (parsed.data.preferenceOnly) {
      const subscription = await prisma.subscription.update({
        where: { tenantId: session.tenantId },
        data: {
          paymentProvider: parsed.data.paymentProvider,
          billingCycle: parsed.data.billingCycle,
        },
      });
      return NextResponse.json({ subscription, pendingVerification: false });
    }

    // Seguridad financiera: NUNCA auto-confirmar pagos ni activar por reporte del usuario.
    // Todo reporte de pago queda en PENDING_VERIFICATION hasta validación real (Super Admin o webhook).
    const now = new Date();
    const dueDate =
      currentSub?.currentPeriodEnd && currentSub.currentPeriodEnd > now
        ? currentSub.currentPeriodEnd
        : now;

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.create({
        data: {
          tenantId: session.tenantId,
          invoiceNumber: buildInvoiceNumber(),
          planCode,
          billingCycle: parsed.data.billingCycle,
          amountCrc: priceCrc,
          provider: parsed.data.paymentProvider,
          reference: parsed.data.sinpeReference || "",
          receiptNote:
            parsed.data.receiptNote ||
            `Solicitud de ${parsed.data.billingCycle === "ANNUAL" ? "renovación anual" : "renovación mensual"} al plan ${planCode}.`,
          status: "PENDING_VERIFICATION",
          dueDate,
          paidAt: parsed.data.sinpeReference ? now : null,
          createdByUserId: session.userId,
        },
      });

      const subscription = await tx.subscription.update({
        where: { tenantId: session.tenantId },
        data: {
          paymentProvider: parsed.data.paymentProvider,
          financialStatus: "PENDING_PAYMENT",
        },
      });

      return { subscription, payment };
    });

    return NextResponse.json({
      subscription: result.subscription,
      payment: result.payment,
      pendingVerification: true,
      message:
        "Tu solicitud y comprobante quedaron registrados en estado 'Pendiente de verificación'. El equipo administrativo activará o renovará tu plan una vez confirmado el pago.",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
