import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { encryptSecret } from "@/lib/crypto";

const patchHaciendaSchema = z.object({
  legalName: z.string().trim().min(2, "Ingrese la razón social."),
  idType: z.enum(["01", "02", "03", "04"]),
  taxId: z.string().trim().optional().default(""),
  economicActivity: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "La actividad económica debe tener 6 dígitos."),
  branchCode: z.string().trim().regex(/^\d{3}$/, "Sucursal debe tener 3 dígitos (ej: 001)."),
  terminalCode: z.string().trim().regex(/^\d{5}$/, "Terminal debe tener 5 dígitos (ej: 00001)."),
  environment: z.enum(["LOCAL_SIMULATION", "SANDBOX", "PRODUCTION"]),
  atvUsername: z.string().trim().optional().default(""),
  atvPassword: z.string().optional().default(""),
  p12Pin: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}$/.test(v), "El PIN de la llave criptográfica debe tener 4 dígitos.")
    .optional()
    .default(""),
});

function serializeHaciendaResponse(
  tenant: {
    legalName: string;
    idType: string;
    taxId: string;
    economicActivity: string;
    branchCode: string;
    terminalCode: string;
    haciendaMode: string;
  },
  config: {
    environment: string;
    atvUsername: string;
    atvPasswordEnc: string;
    p12FileName: string;
    p12SizeBytes: number;
    p12DataEnc: string;
    p12PinEnc: string;
    p12UploadedAt: Date | null;
    lastTestAt: Date | null;
    lastTestStatus: string;
    lastTestMessage: string;
  } | null
) {
  return {
    fiscal: {
      legalName: tenant.legalName,
      idType: tenant.idType,
      taxId: tenant.taxId,
      economicActivity: tenant.economicActivity,
      branchCode: tenant.branchCode,
      terminalCode: tenant.terminalCode,
    },
    hacienda: {
      environment: config?.environment || tenant.haciendaMode || "LOCAL_SIMULATION",
      atvUsername: config?.atvUsername || "",
      hasAtvPassword: Boolean(config?.atvPasswordEnc),
      p12FileName: config?.p12FileName || "",
      p12SizeBytes: config?.p12SizeBytes || 0,
      p12UploadedAt: config?.p12UploadedAt || null,
      hasP12: Boolean(config?.p12DataEnc),
      hasP12Pin: Boolean(config?.p12PinEnc),
      lastTestAt: config?.lastTestAt || null,
      lastTestStatus: config?.lastTestStatus || "UNCONFIGURED",
      lastTestMessage: config?.lastTestMessage || "",
    },
  };
}

export async function GET() {
  try {
    const session = await requireSession(["OWNER"]);
    const config = await prisma.haciendaConfig.findUnique({
      where: { tenantId: session.tenantId },
    });
    return NextResponse.json(serializeHaciendaResponse(session.tenant, config));
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = patchHaciendaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de Hacienda inválidos." },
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

    const result = await prisma.$transaction(async (tx) => {
      const updatedTenant = await tx.tenant.update({
        where: { id: session.tenantId },
        data: {
          legalName: data.legalName,
          idType: data.idType,
          taxId: cleanTaxId,
          economicActivity: data.economicActivity,
          branchCode: data.branchCode,
          terminalCode: data.terminalCode,
          haciendaMode: data.environment,
        },
      });

      const existing = await tx.haciendaConfig.findUnique({
        where: { tenantId: session.tenantId },
      });

      const nextPasswordEnc = data.atvPassword.trim()
        ? encryptSecret(data.atvPassword.trim())
        : existing?.atvPasswordEnc || "";

      const nextPinEnc = data.p12Pin.trim()
        ? encryptSecret(data.p12Pin.trim())
        : existing?.p12PinEnc || "";

      const updatedConfig = await tx.haciendaConfig.upsert({
        where: { tenantId: session.tenantId },
        create: {
          tenantId: session.tenantId,
          environment: data.environment,
          atvUsername: data.atvUsername,
          atvPasswordEnc: nextPasswordEnc,
          p12PinEnc: nextPinEnc,
        },
        update: {
          environment: data.environment,
          atvUsername: data.atvUsername,
          atvPasswordEnc: nextPasswordEnc,
          p12PinEnc: nextPinEnc,
        },
      });

      return { updatedTenant, updatedConfig };
    });

    return NextResponse.json(
      serializeHaciendaResponse(result.updatedTenant, result.updatedConfig)
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
