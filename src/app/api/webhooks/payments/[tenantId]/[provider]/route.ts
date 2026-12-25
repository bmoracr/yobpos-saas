import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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

    let payload: unknown = null;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
    }

    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "Evento webhook inválido." }, { status: 400 });
    }

    return NextResponse.json({
      received: true,
      tenantId,
      provider: normalizedProvider,
      environment: gateway.environment,
    });
  } catch (error) {
    console.error("[YOB.POS Webhook Error]", error);
    return NextResponse.json({ error: "Error procesando webhook." }, { status: 500 });
  }
}
