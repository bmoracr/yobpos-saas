import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { recordAuditLog } from "@/lib/audit";
import { round2 } from "@/lib/format";
import { HEX_COLOR_REGEX, isValidLogoUrl } from "@/lib/validation";

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2),
  legalName: z.string().trim().min(2),
  businessType: z.enum(["PULPERIA", "ABARROTES", "ROPA", "GENERAL"]),
  idType: z.enum(["01", "02", "03", "04"]),
  taxId: z.string().trim().optional().default(""),
  economicActivity: z.string().trim().min(4),
  email: z.string().trim().email(),
  phone: z.string().trim().optional().default(""),
  sinpePhone: z.string().trim().optional().default(""),
  province: z.string().trim().optional().default("San José"),
  canton: z.string().trim().optional().default("Central"),
  district: z.string().trim().optional().default("Carmen"),
  address: z.string().trim().optional().default("Costa Rica"),
  usdExchangeRate: z.number().min(300).max(1200),
  haciendaMode: z.enum(["LOCAL_SIMULATION", "SANDBOX", "PRODUCTION"]),
  branchCode: z.string().trim().regex(/^\d{3}$/, "Sucursal debe tener 3 dígitos (ej: 001)."),
  terminalCode: z.string().trim().regex(/^\d{5}$/, "Terminal debe tener 5 dígitos (ej: 00001)."),
  brandColor: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "El color de marca debe ser hexadecimal (#RRGGBB).")
    .optional()
    .default("#059669"),
  logoInitials: z.string().trim().max(3, "Máximo 3 iniciales.").optional().default(""),
  logoUrl: z
    .string()
    .trim()
    .refine(
      isValidLogoUrl,
      "El logotipo debe ser una URL válida o una imagen PNG/JPG/WebP."
    )
    .optional()
    .default(""),
  receiptFooter: z.string().trim().optional().default(""),
});

export async function GET() {
  try {
    const session = await requireSession();
    return NextResponse.json({ tenant: session.tenant });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const isCustomBranchOrTerminal =
      (data.branchCode !== session.tenant.branchCode ||
        data.terminalCode !== session.tenant.terminalCode) &&
      (data.branchCode !== "001" || data.terminalCode !== "00001");
    if (isCustomBranchOrTerminal) {
      const denied = assertPlanFeature(session, "MULTI_BRANCH");
      if (denied) return denied;
    }
    const cleanTaxId = data.taxId ? data.taxId.replace(/\D/g, "") || data.taxId : "";
    const tenant = await prisma.tenant.update({
      where: { id: session.tenantId },
      data: {
        name: data.name,
        legalName: data.legalName,
        businessType: data.businessType,
        idType: data.idType,
        taxId: cleanTaxId,
        economicActivity: data.economicActivity,
        email: data.email,
        phone: data.phone,
        sinpePhone: data.sinpePhone,
        province: data.province,
        canton: data.canton,
        district: data.district,
        address: data.address,
        usdExchangeRate: round2(data.usdExchangeRate),
        haciendaMode: data.haciendaMode,
        branchCode: data.branchCode,
        terminalCode: data.terminalCode,
        brandColor: data.brandColor,
        logoInitials: data.logoInitials.toUpperCase(),
        logoUrl: data.logoUrl,
        receiptFooter: data.receiptFooter,
      },
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "SETTINGS_UPDATED",
      entityType: "SETTINGS",
      entityId: tenant.id,
      summary: `Actualizó configuración de ${tenant.name} (sucursal ${tenant.branchCode}-${tenant.terminalCode}, modalidad ${tenant.haciendaMode})`,
      severity: "INFO",
      before: {
        name: session.tenant.name,
        branchCode: session.tenant.branchCode,
        terminalCode: session.tenant.terminalCode,
        haciendaMode: session.tenant.haciendaMode,
      },
      after: {
        name: tenant.name,
        branchCode: tenant.branchCode,
        terminalCode: tenant.terminalCode,
        haciendaMode: tenant.haciendaMode,
      },
    });

    return NextResponse.json({ tenant });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
