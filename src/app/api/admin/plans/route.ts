import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { PLAN_FEATURES } from "@/lib/features";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "@/lib/platform-audit";

const createPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .transform((s) => s.toUpperCase().replace(/[^A-Z0-9_]/g, "_")),
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(180).optional().default(""),
  monthlyPriceCrc: z.number().min(0),
  annualPriceCrc: z.number().min(0),
  maxUsers: z.number().int().min(1).max(1000).default(2),
  maxProducts: z.number().int().min(10).max(1000000).default(500),
  maxBranches: z.number().int().min(1).max(500).default(1),
  maxStorageMb: z.number().int().min(10).max(100000).default(100),
  trialDays: z.number().int().min(0).max(90).default(14),
  graceDays: z.number().int().min(0).max(60).default(5),
  promoLabel: z.string().trim().max(80).optional().default(""),
  promoDiscountPct: z.number().min(0).max(90).optional().default(0),
  features: z.array(z.string()).default([]),
  isHighlight: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    await requirePlatformSession("PLANS_VIEW");
    await ensurePlatformDefaults();

    const [plans, usageRows, history] = await Promise.all([
      prisma.subscriptionPlan.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.subscription.groupBy({
        by: ["planCode"],
        _count: { _all: true },
      }),
      prisma.planChangeHistory.findMany({
        include: { tenant: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
    ]);

    const usageMap = new Map<string, number>();
    for (const r of usageRows) {
      usageMap.set(r.planCode, r._count._all);
    }

    return NextResponse.json({
      plans: plans.map((p) => ({
        ...p,
        features: (() => {
          try {
            return JSON.parse(p.featuresJson) as string[];
          } catch {
            return [];
          }
        })(),
        tenantsCount: usageMap.get(p.code) || 0,
      })),
      history,
      availableFeatures: Object.values(PLAN_FEATURES).map((f) => ({
        key: f.key,
        label: f.label,
        defaultPlan: f.requiredPlan,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("PLANS_MANAGE");
    await ensurePlatformDefaults();

    const body = await request.json();
    const parsed = createPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de plan inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const exists = await prisma.subscriptionPlan.findUnique({
      where: { code: d.code },
    });
    if (exists) {
      return NextResponse.json(
        { error: `Ya existe un plan con el código ${d.code}.` },
        { status: 409 }
      );
    }

    const totalPlans = await prisma.subscriptionPlan.count();
    const plan = await prisma.subscriptionPlan.create({
      data: {
        code: d.code,
        name: d.name,
        tagline: d.tagline,
        monthlyPriceCrc: d.monthlyPriceCrc,
        annualPriceCrc: d.annualPriceCrc,
        maxUsers: d.maxUsers,
        maxProducts: d.maxProducts,
        maxBranches: d.maxBranches,
        maxStorageMb: d.maxStorageMb,
        trialDays: d.trialDays,
        graceDays: d.graceDays,
        promoLabel: d.promoLabel,
        promoDiscountPct: d.promoDiscountPct,
        featuresJson: JSON.stringify(d.features),
        isHighlight: d.isHighlight,
        isActive: true,
        isArchived: false,
        sortOrder: totalPlans,
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLAN_CREATED",
      module: "plans",
      entityType: "SubscriptionPlan",
      entityId: plan.id,
      summary: `Plan "${plan.name}" (${plan.code}) creado con precio ₡${plan.monthlyPriceCrc}/mes.`,
      after: { code: plan.code, monthlyPriceCrc: plan.monthlyPriceCrc, features: d.features },
      severity: "INFO",
    });

    return NextResponse.json({ operationId, plan }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
