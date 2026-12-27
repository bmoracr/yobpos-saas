import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  hashPassword,
  requirePlatformSession,
} from "@/lib/auth";
import { getSaasPlan } from "@/lib/constants";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "@/lib/platform-audit";
import { deriveDisplayStatus } from "@/lib/platform-rbac";
import { getStarterCategories, getStarterProducts } from "@/lib/starter-catalog";

const createTenantSchema = z.object({
  name: z.string().trim().min(2, "Ingrese el nombre comercial del negocio.").max(120),
  legalName: z.string().trim().max(160).optional().default(""),
  businessType: z
    .enum(["PULPERIA", "ABARROTES", "ROPA", "GENERAL"])
    .default("PULPERIA"),
  idType: z.enum(["01", "02", "03", "04"]).default("02"),
  taxId: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email("Ingrese un correo válido para el comercio."),
  phone: z.string().trim().max(30).optional().default(""),
  sinpePhone: z.string().trim().max(30).optional().default(""),
  province: z.string().trim().max(60).optional().default("San José"),
  canton: z.string().trim().max(60).optional().default("Central"),
  district: z.string().trim().max(60).optional().default("Carmen"),
  address: z.string().trim().max(240).optional().default("Costa Rica"),
  branchesCount: z.number().int().min(1).max(100).optional().default(1),
  planCode: z.string().trim().min(2).max(40).default("EMPRENDEDOR"),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  initialOperationalStatus: z
    .enum(["PENDING", "TRIAL", "ACTIVE"])
    .default("TRIAL"),
  initialFinancialStatus: z
    .enum(["TRIAL", "PENDING_PAYMENT", "UP_TO_DATE"])
    .default("TRIAL"),
  trialDays: z.number().int().min(0).max(90).optional().default(14),
  ownerName: z.string().trim().min(2, "Ingrese el nombre del propietario.").max(120),
  ownerEmail: z.string().trim().email("Ingrese un correo válido para el propietario."),
  ownerPassword: z
    .string()
    .min(6, "La contraseña temporal debe tener al menos 6 caracteres.")
    .max(100),
  seedStarterCatalog: z.boolean().optional().default(false),
});

export async function GET(request: Request) {
  try {
    await requirePlatformSession("TENANTS_VIEW");
    await ensurePlatformDefaults();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const operationalFilter = (searchParams.get("operationalStatus") || "").trim();
    const financialFilter = (searchParams.get("financialStatus") || "").trim();
    const planFilter = (searchParams.get("planCode") || "").trim();
    const displayFilter = (searchParams.get("status") || "").trim();

    const [tenants, latestSales, latestEvents] = await Promise.all([
      prisma.tenant.findMany({
        include: {
          subscription: true,
          users: {
            select: {
              id: true,
              name: true,
              email: true,
              username: true,
              role: true,
              isActive: true,
            },
            orderBy: { createdAt: "asc" },
          },
          _count: {
            select: {
              users: true,
              products: { where: { isActive: true } },
              sales: true,
              cashSessions: { where: { status: "OPEN" } },
              subscriptionPayments: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.groupBy({
        by: ["tenantId"],
        _max: { createdAt: true },
      }),
      prisma.productEvent.groupBy({
        by: ["tenantId"],
        where: { tenantId: { not: null } },
        _max: { createdAt: true },
      }),
    ]);

    const saleMaxMap = new Map<string, Date>();
    for (const row of latestSales) {
      if (row._max.createdAt) saleMaxMap.set(row.tenantId, row._max.createdAt);
    }

    const eventMaxMap = new Map<string, Date>();
    for (const row of latestEvents) {
      if (row.tenantId && row._max.createdAt) {
        eventMaxMap.set(row.tenantId, row._max.createdAt);
      }
    }

    const enriched = tenants.map((t) => {
      const owner =
        t.users.find((u) => u.role === "OWNER") ||
        t.users.find((u) => u.role === "SUPER_ADMIN") ||
        t.users[0] ||
        null;

      const sub = t.subscription;
      const operationalStatus = t.operationalStatus || "ACTIVE";
      const financialStatus = sub?.financialStatus || "TRIAL";
      const displayStatus = deriveDisplayStatus(operationalStatus, financialStatus);

      const candidates = [
        t.lastActivityAt,
        saleMaxMap.get(t.id) || null,
        eventMaxMap.get(t.id) || null,
      ].filter((d): d is Date => Boolean(d));
      const lastActivityAt =
        candidates.length > 0
          ? candidates.reduce((latest, cur) => (cur > latest ? cur : latest))
          : null;

      return {
        id: t.id,
        name: t.name,
        legalName: t.legalName,
        businessType: t.businessType,
        taxId: t.taxId,
        email: t.email,
        phone: t.phone,
        sinpePhone: t.sinpePhone,
        haciendaMode: t.haciendaMode,
        branchesCount: t.branchesCount,
        operationalStatus,
        financialStatus,
        displayStatus,
        suspendedAt: t.suspendedAt,
        suspendedReason: t.suspendedReason,
        archivedAt: t.archivedAt,
        lastActivityAt,
        createdAt: t.createdAt,
        owner: owner
          ? {
              id: owner.id,
              name: owner.name,
              email: owner.email || owner.username || "",
            }
          : null,
        subscription: sub
          ? {
              id: sub.id,
              planCode: sub.planCode,
              status: sub.status,
              financialStatus: sub.financialStatus,
              priceCrc: sub.priceCrc,
              billingCycle: sub.billingCycle,
              paymentProvider: sub.paymentProvider,
              trialEndsAt: sub.trialEndsAt,
              currentPeriodEnd: sub.currentPeriodEnd,
              gracePeriodEndsAt: sub.gracePeriodEndsAt,
              cancelledAt: sub.cancelledAt,
              maxUsers: sub.maxUsers,
              maxProducts: sub.maxProducts,
              maxBranches: sub.maxBranches,
            }
          : null,
        counts: {
          users: t._count.users,
          activeUsers: t.users.filter((u) => u.isActive).length,
          products: t._count.products,
          sales: t._count.sales,
          openSessions: t._count.cashSessions,
          payments: t._count.subscriptionPayments,
        },
      };
    });

    // KPIs globales sobre TODOS los comercios (antes de filtrar)
    const summary = {
      total: enriched.length,
      active: enriched.filter((t) => t.displayStatus === "ACTIVE").length,
      trial: enriched.filter((t) => t.displayStatus === "TRIAL").length,
      pending: enriched.filter((t) => t.displayStatus === "PENDING").length,
      pendingPayment: enriched.filter((t) => t.displayStatus === "PENDING_PAYMENT").length,
      overdue: enriched.filter((t) => t.displayStatus === "OVERDUE").length,
      suspended: enriched.filter((t) => t.displayStatus === "SUSPENDED").length,
      cancelled: enriched.filter((t) => t.displayStatus === "CANCELLED").length,
      archived: enriched.filter((t) => t.displayStatus === "ARCHIVED").length,
    };

    const filtered = enriched.filter((t) => {
      if (operationalFilter && t.operationalStatus !== operationalFilter) return false;
      if (financialFilter && t.financialStatus !== financialFilter) return false;
      if (planFilter && (t.subscription?.planCode || "") !== planFilter) return false;
      if (displayFilter && t.displayStatus !== displayFilter) return false;
      if (q) {
        const haystack = [
          t.id,
          t.name,
          t.legalName,
          t.taxId,
          t.email,
          t.owner?.name || "",
          t.owner?.email || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const availablePlans = await prisma.subscriptionPlan.findMany({
      where: { isArchived: false },
      orderBy: { sortOrder: "asc" },
      select: {
        code: true,
        name: true,
        monthlyPriceCrc: true,
        annualPriceCrc: true,
        maxUsers: true,
        maxProducts: true,
        maxBranches: true,
      },
    });

    return NextResponse.json({
      summary,
      tenants: filtered,
      availablePlans,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("TENANTS_MANAGE");
    await ensurePlatformDefaults();

    const body = await request.json();
    const parsed = createTenantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const ownerEmailLower = d.ownerEmail.toLowerCase();
    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ email: ownerEmailLower }, { username: ownerEmailLower }] },
    });
    if (existingUser) {
      return NextResponse.json(
        { error: "Ya existe un usuario registrado con ese correo de propietario." },
        { status: 409 }
      );
    }

    const dbPlan = await prisma.subscriptionPlan.findUnique({
      where: { code: d.planCode },
    });
    const fallbackPlan = getSaasPlan(d.planCode);
    const planCode = dbPlan?.code || fallbackPlan.code;
    const priceCrc =
      d.billingCycle === "ANNUAL"
        ? dbPlan?.annualPriceCrc ?? fallbackPlan.annualPriceCrc
        : dbPlan?.monthlyPriceCrc ?? fallbackPlan.monthlyPriceCrc;
    const maxUsers = dbPlan?.maxUsers ?? fallbackPlan.maxUsers;
    const maxProducts = dbPlan?.maxProducts ?? fallbackPlan.maxProducts;
    const maxBranches = dbPlan?.maxBranches ?? 1;
    const maxStorageMb = dbPlan?.maxStorageMb ?? 100;

    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + d.trialDays * 86400000);
    const periodDays =
      d.initialFinancialStatus === "UP_TO_DATE"
        ? d.billingCycle === "ANNUAL"
          ? 365
          : 30
        : Math.max(d.trialDays, 1);
    const currentPeriodEnd = new Date(now.getTime() + periodDays * 86400000);

    const passwordHash = await hashPassword(d.ownerPassword);
    const subStatus =
      d.initialFinancialStatus === "UP_TO_DATE"
        ? "ACTIVE"
        : d.initialFinancialStatus === "PENDING_PAYMENT"
          ? "PAST_DUE"
          : "TRIAL";

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: d.name,
          legalName: d.legalName || d.name,
          businessType: d.businessType,
          idType: d.idType,
          taxId: d.taxId || "0-000-000000",
          email: d.email.toLowerCase(),
          phone: d.phone,
          sinpePhone: d.sinpePhone,
          province: d.province,
          canton: d.canton,
          district: d.district,
          address: d.address,
          branchesCount: d.branchesCount,
          operationalStatus: d.initialOperationalStatus,
          lastActivityAt: now,
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planCode,
          status: subStatus,
          financialStatus: d.initialFinancialStatus,
          priceCrc,
          billingCycle: d.billingCycle,
          paymentProvider: "SINPE_MANUAL",
          trialEndsAt,
          currentPeriodEnd,
          maxUsers,
          maxProducts,
          maxBranches,
          maxStorageMb,
        },
      });

      const owner = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: d.ownerName,
          email: ownerEmailLower,
          username: ownerEmailLower.split("@")[0] + "_" + tenant.id.slice(-4),
          passwordHash,
          role: "OWNER",
          isActive: true,
        },
      });

      if (d.seedStarterCatalog) {
        const categories = getStarterCategories(d.businessType);
        const categoryIdMap = new Map<string, string>();
        for (const cat of categories) {
          const createdCat = await tx.category.create({
            data: {
              tenantId: tenant.id,
              name: cat.name,
              color: cat.color,
            },
          });
          categoryIdMap.set(cat.name, createdCat.id);
        }
        const products = getStarterProducts(d.businessType);
        for (const prod of products) {
          const createdProd = await tx.product.create({
            data: {
              tenantId: tenant.id,
              categoryId: categoryIdMap.get(prod.categoryName) || null,
              name: prod.name,
              description: prod.description,
              sku: prod.sku,
              barcode: prod.barcode,
              cabysCode: prod.cabysCode,
              ivaRate: prod.ivaRate,
              ivaTariffCode: prod.ivaTariffCode,
              unitOfMeasure: prod.unitOfMeasure,
              allowDecimalQty: prod.allowDecimalQty,
              hasVariants: prod.hasVariants,
              price: prod.price,
              cost: prod.cost,
              stock: prod.stock,
              minStock: prod.minStock,
            },
          });
          if (prod.variants && prod.variants.length > 0) {
            for (const v of prod.variants) {
              await tx.productVariant.create({
                data: {
                  tenantId: tenant.id,
                  productId: createdProd.id,
                  size: v.size,
                  color: v.color,
                  sku: v.sku,
                  barcode: v.barcode,
                  stock: v.stock,
                  minStock: v.minStock,
                },
              });
            }
          }
        }
      }

      await tx.planChangeHistory.create({
        data: {
          tenantId: tenant.id,
          fromPlanCode: "NONE",
          toPlanCode: planCode,
          fromPriceCrc: 0,
          toPriceCrc: priceCrc,
          billingCycle: d.billingCycle,
          changedByUserId: session.userId,
          changedByName: session.name,
          reason: "Alta administrativa desde Super Admin",
        },
      });

      return { tenant, subscription, owner };
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "TENANT_CREATED",
      module: "tenants",
      targetTenantId: created.tenant.id,
      targetTenantName: created.tenant.name,
      entityType: "Tenant",
      entityId: created.tenant.id,
      summary: `Comercio "${created.tenant.name}" creado con plan ${planCode} (${d.initialOperationalStatus}/${d.initialFinancialStatus}).`,
      after: {
        name: created.tenant.name,
        email: created.tenant.email,
        planCode,
        operationalStatus: d.initialOperationalStatus,
        financialStatus: d.initialFinancialStatus,
        ownerEmail: ownerEmailLower,
      },
      severity: "INFO",
    });

    return NextResponse.json(
      {
        operationId,
        tenant: created.tenant,
        subscription: created.subscription,
        owner: {
          id: created.owner.id,
          name: created.owner.name,
          email: created.owner.email,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
