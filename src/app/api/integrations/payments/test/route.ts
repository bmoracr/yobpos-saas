import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";

const testGatewaySchema = z.object({
  provider: z.enum(["TILOPAY", "ONVOPAY", "SINPE"]),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = testGatewaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Pasarela inválida." }, { status: 400 });
    }

    const { provider } = parsed.data;
    if (provider === "TILOPAY" || provider === "ONVOPAY") {
      const denied = assertPlanFeature(session, "PAYMENT_GATEWAYS");
      if (denied) return denied;
    }
    const config = await prisma.paymentGatewayConfig.findUnique({
      where: {
        tenantId_provider: {
          tenantId: session.tenantId,
          provider,
        },
      },
    });

    const checks: Array<{ label: string; ok: boolean; detail: string }> = [];

    if (provider === "SINPE") {
      const phoneDigits = (config?.publicKey || session.tenant.sinpePhone || "").replace(/\D/g, "");
      const hasPhone = phoneDigits.length === 8;
      const hasHolder = Boolean(config?.apiUser?.trim());
      checks.push({
        label: "Teléfono SINPE Móvil (8 dígitos Costa Rica)",
        ok: hasPhone,
        detail: hasPhone
          ? `Número configurado: ${config?.publicKey || session.tenant.sinpePhone}`
          : "Ingresa un número móvil costarricense válido de 8 dígitos.",
      });
      checks.push({
        label: "Nombre del titular / comercio",
        ok: hasHolder,
        detail: hasHolder
          ? `Titular visible: ${config?.apiUser}`
          : "Indica el nombre que verá el cliente al hacer el SINPE.",
      });
    } else if (provider === "TILOPAY") {
      const hasKey = Boolean(config?.publicKey?.trim());
      const hasUser = Boolean(config?.apiUser?.trim());
      const hasSecret = Boolean(config?.secretKeyEnc);
      checks.push({
        label: "API Key de Tilopay",
        ok: hasKey,
        detail: hasKey ? "API Key presente." : "Ingresa la API Key de tu comercio en Tilopay.",
      });
      checks.push({
        label: "Usuario API de Tilopay",
        ok: hasUser,
        detail: hasUser ? `Usuario: ${config?.apiUser}` : "Ingresa el Usuario API de Tilopay.",
      });
      checks.push({
        label: "Contraseña API cifrada",
        ok: hasSecret,
        detail: hasSecret
          ? "Contraseña almacenada de forma cifrada (AES-256-GCM)."
          : "Ingresa y guarda la contraseña API de Tilopay.",
      });
    } else {
      const pub = config?.publicKey?.trim() || "";
      const hasPub = pub.startsWith("onvo_") && pub.length >= 10;
      const hasSecret = Boolean(config?.secretKeyEnc);
      checks.push({
        label: "Llave Pública OnvoPay (prefijo onvo_)",
        ok: hasPub,
        detail: hasPub
          ? "Llave pública con formato OnvoPay válido."
          : "La llave pública de OnvoPay debe comenzar con 'onvo_'.",
      });
      checks.push({
        label: "Llave Secreta cifrada",
        ok: hasSecret,
        detail: hasSecret
          ? "Llave secreta almacenada de forma cifrada (AES-256-GCM)."
          : "Ingresa y guarda tu llave secreta de OnvoPay.",
      });
    }

    const allOk = checks.every((c) => c.ok);
    const status = allOk ? "VERIFIED" : "ERROR";
    const message = allOk
      ? `${provider} verificado y listo para operar en ${config?.environment || "SANDBOX"}.`
      : `Faltan campos por completar o corregir en ${provider}.`;
    const now = new Date();

    if (config) {
      await prisma.paymentGatewayConfig.update({
        where: { id: config.id },
        data: {
          lastTestAt: now,
          lastTestStatus: status,
          lastTestMessage: message,
        },
      });
    }

    return NextResponse.json({ status, message, checks, testedAt: now });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
