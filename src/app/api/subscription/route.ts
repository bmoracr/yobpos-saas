import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { getSaasPlan } from "@/lib/constants";

const updateSubscriptionSchema = z.object({
  planCode: z.enum(["EMPRENDEDOR", "PROFESIONAL", "EMPRESARIAL"]),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  paymentProvider: z.enum(["TILOPAY", "ONVOPAY", "SINPE_MANUAL"]),
  simulatePayment: z.boolean().optional().default(true),
  sinpeReference: z.string().trim().max(80).optional().default(""),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER"]);
    const [activeUsers, activeProducts] = await Promise.all([
      prisma.user.count({
        where: {
          tenantId: session.tenantId,
          isActive: true,
          role: { not: "ACCOUNTANT" },
        },
      }),
      prisma.product.count({ where: { tenantId: session.tenantId, isActive: true } }),
    ]);

    return NextResponse.json({
      subscription: session.subscription,
      usage: {
        users: activeUsers,
        products: activeProducts,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = updateSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const plan = getSaasPlan(parsed.data.planCode);
    const priceCrc =
      parsed.data.billingCycle === "ANNUAL" ? plan.annualPriceCrc : plan.monthlyPriceCrc;

    const now = new Date();
    const daysToAdd = parsed.data.billingCycle === "ANNUAL" ? 365 : 30;
    const nextPeriodEnd = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

    const subscription = await prisma.subscription.update({
      where: { tenantId: session.tenantId },
      data: {
        planCode: plan.code,
        billingCycle: parsed.data.billingCycle,
        paymentProvider: parsed.data.paymentProvider,
        priceCrc,
        status: parsed.data.simulatePayment ? "ACTIVE" : "TRIAL",
        currentPeriodEnd: nextPeriodEnd,
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
      },
    });

    return NextResponse.json({ subscription });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
