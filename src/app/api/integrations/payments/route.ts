import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { assertPlanFeature } from "@/lib/plan-guard";
import { trackServerEvent } from "@/lib/telemetry";

const PROVIDERS = ["TILOPAY", "ONVOPAY", "SINPE"] as const;

const patchGatewaySchema = z.object({
  provider: z.enum(PROVIDERS),
  isEnabled: z.boolean(),
  environment: z.enum(["SANDBOX", "PRODUCTION"]).default("SANDBOX"),
  publicKey: z.string().trim().optional().default(""),
  apiUser: z.string().trim().optional().default(""),
  secretKey: z.string().optional().default(""),
  webhookSecret: z.string().optional().default(""),
  extraMeta: z
    .object({
      bankName: z.string().trim().optional().default(""),
      iban: z.string().trim().optional().default(""),
    })
    .optional(),
});

function formatGateway(
  tenantId: string,
  provider: (typeof PROVIDERS)[number],
  row?: {
    isEnabled: boolean;
    environment: string;
    publicKey: string;
    apiUser: string;
    extraMeta: string;
    secretKeyEnc: string;
    webhookSecretEnc: string;
    lastTestAt: Date | null;
    lastTestStatus: string;
    lastTestMessage: string;
  }
) {
  let parsedMeta: { bankName?: string; iban?: string } = {};
  try {
    parsedMeta = row?.extraMeta ? JSON.parse(row.extraMeta) : {};
  } catch {
    parsedMeta = {};
  }

  return {
    provider,
    isEnabled: row?.isEnabled ?? false,
    environment: row?.environment ?? (provider === "SINPE" ? "PRODUCTION" : "SANDBOX"),
    publicKey: row?.publicKey ?? "",
    apiUser: row?.apiUser ?? "",
    extraMeta: {
      bankName: parsedMeta.bankName ?? "",
      iban: parsedMeta.iban ?? "",
    },
    hasSecretKey: Boolean(row?.secretKeyEnc),
    hasWebhookSecret: Boolean(row?.webhookSecretEnc),
    webhookUrl:
      provider === "SINPE"
        ? ""
        : `/api/webhooks/payments/${tenantId}/${provider.toLowerCase()}`,
    lastTestAt: row?.lastTestAt ?? null,
    lastTestStatus: row?.lastTestStatus ?? "UNCONFIGURED",
    lastTestMessage: row?.lastTestMessage ?? "",
  };
}

export async function GET() {
  try {
    const session = await requireSession(["OWNER"]);
    const rows = await prisma.paymentGatewayConfig.findMany({
      where: { tenantId: session.tenantId },
    });
    const rowMap = new Map(rows.map((r) => [r.provider, r]));

    const gateways = PROVIDERS.map((provider) => {
      const existing = rowMap.get(provider);
      if (!existing && provider === "SINPE" && session.tenant.sinpePhone) {
        return formatGateway(session.tenantId, provider, {
          isEnabled: true,
          environment: "PRODUCTION",
          publicKey: session.tenant.sinpePhone,
          apiUser: session.tenant.name,
          extraMeta: "{}",
          secretKeyEnc: "",
          webhookSecretEnc: "",
          lastTestAt: null,
          lastTestStatus: "UNCONFIGURED",
          lastTestMessage: "",
        });
      }
      return formatGateway(session.tenantId, provider, existing);
    });

    return NextResponse.json({ gateways });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = patchGatewaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de pasarela inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.provider === "TILOPAY" || data.provider === "ONVOPAY") {
      const denied = assertPlanFeature(session, "PAYMENT_GATEWAYS");
      if (denied) return denied;
    }
    const existing = await prisma.paymentGatewayConfig.findUnique({
      where: {
        tenantId_provider: {
          tenantId: session.tenantId,
          provider: data.provider,
        },
      },
    });

    const nextSecretEnc = data.secretKey.trim()
      ? encryptSecret(data.secretKey.trim())
      : existing?.secretKeyEnc || "";

    const nextWebhookEnc = data.webhookSecret.trim()
      ? encryptSecret(data.webhookSecret.trim())
      : existing?.webhookSecretEnc || "";

    const extraMetaJson = JSON.stringify({
      bankName: data.extraMeta?.bankName || "",
      iban: data.extraMeta?.iban || "",
    });

    const updated = await prisma.$transaction(async (tx) => {
      const gateway = await tx.paymentGatewayConfig.upsert({
        where: {
          tenantId_provider: {
            tenantId: session.tenantId,
            provider: data.provider,
          },
        },
        create: {
          tenantId: session.tenantId,
          provider: data.provider,
          isEnabled: data.isEnabled,
          environment: data.environment,
          publicKey: data.publicKey,
          apiUser: data.apiUser,
          extraMeta: extraMetaJson,
          secretKeyEnc: nextSecretEnc,
          webhookSecretEnc: nextWebhookEnc,
        },
        update: {
          isEnabled: data.isEnabled,
          environment: data.environment,
          publicKey: data.publicKey,
          apiUser: data.apiUser,
          extraMeta: extraMetaJson,
          secretKeyEnc: nextSecretEnc,
          webhookSecretEnc: nextWebhookEnc,
        },
      });

      if (data.provider === "SINPE") {
        await tx.tenant.update({
          where: { id: session.tenantId },
          data: { sinpePhone: data.publicKey },
        });
      }

      return gateway;
    });

    await trackServerEvent({
      tenantId: session.tenantId,
      userId: session.userId,
      eventType: "FEATURE_USED",
      module: "integraciones",
      elementId: "payment_gateway_saved",
      path: "/api/integrations/payments",
      metadata: { provider: data.provider },
    });

    return NextResponse.json({
      gateway: formatGateway(session.tenantId, data.provider, updated),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
