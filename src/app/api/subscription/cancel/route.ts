import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { createBillingNotification } from "@/lib/billing-service";

const cancelSchema = z.object({
  action: z.enum(["CANCEL", "REACTIVATE"]).default("CANCEL"),
  reason: z.string().trim().max(300).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const sub = session.subscription;
    if (!sub) {
      return NextResponse.json({ error: "Sin suscripción." }, { status: 404 });
    }

    if (parsed.data.action === "REACTIVATE") {
      const updated = await prisma.subscription.update({
        where: { tenantId: session.tenantId },
        data: {
          cancelAtPeriodEnd: false,
          cancelReason: "",
          ...(sub.financialStatus === "CANCELLED"
            ? { financialStatus: "PENDING_PAYMENT" }
            : {}),
        },
      });
      await createBillingNotification({
        tenantId: session.tenantId,
        category: "REACTIVATED",
        title: "Renovación reactivada",
        description: "Tu suscripción volverá a renovarse según las condiciones de tu plan.",
        priority: "NORMAL",
        actionHref: "/app/suscripcion",
      });
      return NextResponse.json({ subscription: updated });
    }

    // Cancela renovación automática manteniendo acceso hasta currentPeriodEnd sin borrar datos
    const updated = await prisma.subscription.update({
      where: { tenantId: session.tenantId },
      data: {
        autoRenew: false,
        cancelAtPeriodEnd: true,
        cancelReason: parsed.data.reason,
        cancelledAt: new Date(),
      },
    });

    await createBillingNotification({
      tenantId: session.tenantId,
      category: "CANCELLED",
      title: "Cancelación programada al vencimiento",
      description: `Conservarás acceso completo hasta el ${sub.currentPeriodEnd.toISOString().slice(0, 10)}. Tus datos históricos se mantienen seguros.`,
      priority: "HIGH",
      actionHref: "/app/suscripcion",
    });

    return NextResponse.json({
      subscription: updated,
      effectiveDate: sub.currentPeriodEnd.toISOString(),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
