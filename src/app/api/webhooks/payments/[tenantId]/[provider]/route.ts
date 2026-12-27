import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";

export async function POST(
  request: Request,
  context: { params: Promise<{ tenantId: string; provider: string }> }
) {
  try {
    const { tenantId, provider } = await context.params;
    const normalizedProvider = provider.toUpperCase();
    if (normalizedProvider !== "TILOPAY" && normalizedProvider !== "ONVOPAY") {
      return NextResponse.json({ error: "Proveedor no soportado." }, { status: 400 });
    }

    const gateway = await prisma.paymentGatewayConfig.findUnique({
      where: {
        tenantId_provider: {
          tenantId,
          provider: normalizedProvider,
        },
      },
    });

    if (!gateway || !gateway.isEnabled) {
      return NextResponse.json(
        { error: "Integración de pasarela no encontrada o inactiva." },
        { status: 404 }
      );
    }

    const rawBody = await request.text();
    let payload: Record<string, unknown> | null = null;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
    }

    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Evento webhook inválido." }, { status: 400 });
    }

    // Validación HMAC-SHA256 si existe webhookSecret configurado
    if (gateway.webhookSecretEnc) {
      const secret = decryptSecret(gateway.webhookSecretEnc);
      const signature =
        request.headers.get("x-webhook-signature") ||
        request.headers.get("x-tilopay-signature") ||
        request.headers.get("x-onvopay-signature") ||
        "";
      if (!secret || !signature) {
        return NextResponse.json(
          { error: "Firma de webhook requerida." },
          { status: 401 }
        );
      }
      const expected = crypto
        .createHmac("sha256", secret)
        .update(rawBody, "utf8")
        .digest("hex");
      const sigClean = signature.replace(/^sha256=/, "");
      if (
        sigClean.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(sigClean), Buffer.from(expected))
      ) {
        return NextResponse.json(
          { error: "Firma de webhook inválida." },
          { status: 401 }
        );
      }
    }

    const payloadHash = crypto
      .createHash("sha256")
      .update(rawBody, "utf8")
      .digest("hex");
    const eventId =
      typeof payload.eventId === "string" && payload.eventId.trim()
        ? payload.eventId.trim()
        : typeof payload.id === "string" && payload.id.trim()
          ? `${normalizedProvider}-${payload.id.trim()}`
          : `${normalizedProvider}-${payloadHash.slice(0, 24)}`;

    // Idempotencia estricta: evitar reprocesar eventos repetidos
    const existing = await prisma.webhookEventLog.findUnique({
      where: { eventId },
    });
    if (existing) {
      return NextResponse.json({
        received: true,
        deduplicated: true,
        eventId,
        status: existing.status,
      });
    }

    await prisma.webhookEventLog.create({
      data: {
        provider: normalizedProvider,
        eventId,
        tenantId,
        payloadHash,
        status: "PROCESSED",
      },
    });

    return NextResponse.json({
      received: true,
      deduplicated: false,
      eventId,
      tenantId,
      provider: normalizedProvider,
      environment: gateway.environment,
    });
  } catch (error) {
    console.error("[YOB.POS Webhook Error]", error);
    return NextResponse.json({ error: "Error procesando webhook." }, { status: 500 });
  }
}
