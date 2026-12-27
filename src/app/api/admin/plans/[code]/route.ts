import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

const patchPlanSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().max(180).optional(),
  monthlyPriceCrc: z.number().min(0).optional(),
  annualPriceCrc: z.number().min(0).optional(),
  maxUsers: z.number().int().min(1).max(1000).optional(),
  maxProducts: z.number().int().min(10).max(1000000).optional(),
  maxBranches: z.number().int().min(1).max(500).optional(),
  maxStorageMb: z.number().int().min(10).max(100000).optional(),
  trialDays: z.number().int().min(0).max(90).optional(),
  graceDays: z.number().int().min(0).max(60).optional(),
  promoLabel: z.string().trim().max(80).optional(),
  promoDiscountPct: z.number().min(0).max(90).optional(),
  features: z.array(z.string()).optional(),
  isHighlight: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const session = await requirePlatformSession("PLANS_MANAGE");
    const { code } = await context.params;
    const body = await request.json();
    const parsed = patchPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existing = await prisma.subscriptionPlan.findUnique({ where: { code } });
    if (!existing) {
      return NextResponse.json({ error: "Plan no encontrado." }, { status: 404 });
    }

    const d = parsed.data;
    const updated = await prisma.subscriptionPlan.update({
      where: { code },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.tagline !== undefined ? { tagline: d.tagline } : {}),
        ...(d.monthlyPriceCrc !== undefined ? { monthlyPriceCrc: d.monthlyPriceCrc } : {}),
        ...(d.annualPriceCrc !== undefined ? { annualPriceCrc: d.annualPriceCrc } : {}),
        ...(d.maxUsers !== undefined ? { maxUsers: d.maxUsers } : {}),
        ...(d.maxProducts !== undefined ? { maxProducts: d.maxProducts } : {}),
        ...(d.maxBranches !== undefined ? { maxBranches: d.maxBranches } : {}),
        ...(d.maxStorageMb !== undefined ? { maxStorageMb: d.maxStorageMb } : {}),
        ...(d.trialDays !== undefined ? { trialDays: d.trialDays } : {}),
        ...(d.graceDays !== undefined ? { graceDays: d.graceDays } : {}),
        ...(d.promoLabel !== undefined ? { promoLabel: d.promoLabel } : {}),
        ...(d.promoDiscountPct !== undefined ? { promoDiscountPct: d.promoDiscountPct } : {}),
        ...(d.features !== undefined ? { featuresJson: JSON.stringify(d.features) } : {}),
        ...(d.isHighlight !== undefined ? { isHighlight: d.isHighlight } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.isArchived !== undefined ? { isArchived: d.isArchived } : {}),
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: d.isArchived ? "PLAN_ARCHIVED" : "PLAN_UPDATED",
      module: "plans",
      entityType: "SubscriptionPlan",
      entityId: updated.id,
      summary: `Plan "${updated.name}" (${updated.code}) actualizado.`,
      before: {
        monthlyPriceCrc: existing.monthlyPriceCrc,
        maxUsers: existing.maxUsers,
        isArchived: existing.isArchived,
      },
      after: {
        monthlyPriceCrc: updated.monthlyPriceCrc,
        maxUsers: updated.maxUsers,
        isArchived: updated.isArchived,
      },
      severity: "INFO",
    });

    return NextResponse.json({ operationId, plan: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const session = await requirePlatformSession("PLANS_MANAGE");
    const { code } = await context.params;
    const existing = await prisma.subscriptionPlan.findUnique({ where: { code } });
    if (!existing) {
      return NextResponse.json({ error: "Plan no encontrado." }, { status: 404 });
    }

    const inUseCount = await prisma.subscription.count({
      where: { planCode: code },
    });
    if (inUseCount > 0) {
      return NextResponse.json(
        {
          error: `No se puede eliminar ni archivar "${existing.name}" porque ${inUseCount} comercio(s) lo utilizan actualmente.`,
        },
        { status: 409 }
      );
    }

    await prisma.subscriptionPlan.delete({ where: { code } });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLAN_ARCHIVED",
      module: "plans",
      entityType: "SubscriptionPlan",
      entityId: existing.id,
      summary: `Plan sin uso "${existing.name}" (${existing.code}) eliminado.`,
      before: { code: existing.code, name: existing.name },
      severity: "WARN",
    });

    return NextResponse.json({ operationId, deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
