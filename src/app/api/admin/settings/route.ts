import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { PLAN_FEATURES } from "@/lib/features";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "@/lib/platform-audit";

const patchSettingsSchema = z.object({
  defaultGraceDays: z.number().int().min(0).max(60).optional(),
  defaultTrialDays: z.number().int().min(0).max(90).optional(),
  autoSuspendOverdue: z.boolean().optional(),
  maintenanceEnabled: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(400).optional(),
  platformVersion: z.string().trim().max(30).optional(),
  globalFeatures: z.record(z.string(), z.boolean()).optional(),
  securityPolicy: z
    .object({
      supportSessionMaxMinutes: z.number().int().min(10).max(120).optional(),
      requireReasonForSupport: z.boolean().optional(),
      requireStepUpForDestructive: z.boolean().optional(),
    })
    .optional(),
  tenantOverride: z
    .object({
      tenantId: z.string().min(1),
      overrides: z.record(z.string(), z.boolean()),
    })
    .optional(),
});

export async function GET() {
  try {
    await requirePlatformSession("PLATFORM_SETTINGS_MANAGE");
    await ensurePlatformDefaults();

    const [setting, announcements, tenants] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { id: "global" } }),
      prisma.platformAnnouncement.findMany({
        include: { targetTenant: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.tenant.findMany({
        select: { id: true, name: true, featureOverridesJson: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      setting,
      globalFeatures: (() => {
        try {
          return JSON.parse(setting?.globalFeaturesJson || "{}") as Record<
            string,
            boolean
          >;
        } catch {
          return {};
        }
      })(),
      securityPolicy: (() => {
        try {
          return JSON.parse(setting?.securityPolicyJson || "{}") as Record<
            string,
            unknown
          >;
        } catch {
          return {};
        }
      })(),
      announcements,
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        overrides: (() => {
          try {
            return JSON.parse(t.featureOverridesJson || "{}") as Record<
              string,
              boolean
            >;
          } catch {
            return {};
          }
        })(),
      })),
      featuresCatalog: Object.values(PLAN_FEATURES).map((f) => ({
        key: f.key,
        label: f.label,
        requiredPlan: f.requiredPlan,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePlatformSession("PLATFORM_SETTINGS_MANAGE");
    await ensurePlatformDefaults();

    const body = await request.json();
    const parsed = patchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Configuración inválida." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    if (d.tenantOverride) {
      const tenant = await prisma.tenant.update({
        where: { id: d.tenantOverride.tenantId },
        data: { featureOverridesJson: JSON.stringify(d.tenantOverride.overrides) },
        select: { id: true, name: true, featureOverridesJson: true },
      });
      const operationId = await recordPlatformAudit({
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.platformRole,
        action: "PLATFORM_SETTING_UPDATED",
        module: "settings",
        targetTenantId: tenant.id,
        targetTenantName: tenant.name,
        entityType: "Tenant",
        entityId: tenant.id,
        summary: `Overrides de módulos actualizados para "${tenant.name}".`,
        after: d.tenantOverride.overrides,
        severity: "INFO",
      });
      return NextResponse.json({ operationId, tenant });
    }

    const prev = await prisma.platformSetting.findUnique({ where: { id: "global" } });
    const prevSec = (() => {
      try {
        return JSON.parse(prev?.securityPolicyJson || "{}") as Record<string, unknown>;
      } catch {
        return {};
      }
    })();

    const updated = await prisma.platformSetting.update({
      where: { id: "global" },
      data: {
        ...(d.defaultGraceDays !== undefined
          ? { defaultGraceDays: d.defaultGraceDays }
          : {}),
        ...(d.defaultTrialDays !== undefined
          ? { defaultTrialDays: d.defaultTrialDays }
          : {}),
        ...(d.autoSuspendOverdue !== undefined
          ? { autoSuspendOverdue: d.autoSuspendOverdue }
          : {}),
        ...(d.maintenanceEnabled !== undefined
          ? { maintenanceEnabled: d.maintenanceEnabled }
          : {}),
        ...(d.maintenanceMessage !== undefined
          ? { maintenanceMessage: d.maintenanceMessage }
          : {}),
        ...(d.platformVersion !== undefined
          ? { platformVersion: d.platformVersion }
          : {}),
        ...(d.globalFeatures !== undefined
          ? { globalFeaturesJson: JSON.stringify(d.globalFeatures) }
          : {}),
        ...(d.securityPolicy !== undefined
          ? { securityPolicyJson: JSON.stringify({ ...prevSec, ...d.securityPolicy }) }
          : {}),
        updatedByName: session.name,
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_SETTING_UPDATED",
      module: "settings",
      entityType: "PlatformSetting",
      entityId: "global",
      summary: "Configuración global de la plataforma actualizada.",
      after: {
        defaultGraceDays: updated.defaultGraceDays,
        defaultTrialDays: updated.defaultTrialDays,
        autoSuspendOverdue: updated.autoSuspendOverdue,
        maintenanceEnabled: updated.maintenanceEnabled,
        platformVersion: updated.platformVersion,
      },
      severity: d.maintenanceEnabled ? "WARN" : "INFO",
    });

    return NextResponse.json({ operationId, setting: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
