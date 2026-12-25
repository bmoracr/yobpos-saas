import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { trackServerEvent } from "@/lib/telemetry";

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const contentType = request.headers.get("content-type") || "";

    let fileName = "";
    let fileBuffer: Buffer | null = null;
    let pin = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const rawPin = formData.get("pin");
      if (typeof rawPin === "string") pin = rawPin.trim();
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Adjunte un archivo .p12 o .pfx válido." },
          { status: 400 }
        );
      }
      fileName = file.name;
      fileBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = await request.json();
      fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
      const b64 = typeof body.base64 === "string" ? body.base64.trim() : "";
      pin = typeof body.pin === "string" ? body.pin.trim() : "";
      if (!fileName || !b64) {
        return NextResponse.json(
          { error: "Envíe el nombre del archivo y su contenido codificado." },
          { status: 400 }
        );
      }
      fileBuffer = Buffer.from(b64, "base64");
    }

    const lowerName = fileName.toLowerCase();
    if (!lowerName.endsWith(".p12") && !lowerName.endsWith(".pfx")) {
      return NextResponse.json(
        { error: "Formato inválido. Debe subir la llave criptográfica con extensión .p12 o .pfx." },
        { status: 400 }
      );
    }

    if (!fileBuffer || fileBuffer.length < 64 || fileBuffer.length > 100_000) {
      return NextResponse.json(
        { error: "El tamaño de la llave criptográfica debe estar entre 64 bytes y 100 KB." },
        { status: 400 }
      );
    }

    // Validación básica de estructura PKCS#12 ASN.1 DER (secuencia 0x30)
    if (fileBuffer[0] !== 0x30) {
      return NextResponse.json(
        { error: "El archivo no corresponde a un certificado PKCS#12 (.p12) válido." },
        { status: 400 }
      );
    }

    if (pin && !/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { error: "El PIN del certificado debe ser exactamente de 4 dígitos." },
        { status: 400 }
      );
    }

    const existing = await prisma.haciendaConfig.findUnique({
      where: { tenantId: session.tenantId },
    });

    const p12DataEnc = encryptSecret(fileBuffer.toString("base64"));
    const nextPinEnc = pin ? encryptSecret(pin) : existing?.p12PinEnc || "";
    const now = new Date();

    const updated = await prisma.haciendaConfig.upsert({
      where: { tenantId: session.tenantId },
      create: {
        tenantId: session.tenantId,
        environment: session.tenant.haciendaMode || "LOCAL_SIMULATION",
        p12FileName: fileName,
        p12SizeBytes: fileBuffer.length,
        p12DataEnc,
        p12PinEnc: nextPinEnc,
        p12UploadedAt: now,
      },
      update: {
        p12FileName: fileName,
        p12SizeBytes: fileBuffer.length,
        p12DataEnc,
        p12PinEnc: nextPinEnc,
        p12UploadedAt: now,
      },
    });

    await trackServerEvent({
      tenantId: session.tenantId,
      userId: session.userId,
      eventType: "FEATURE_USED",
      module: "integraciones",
      elementId: "hacienda_p12_uploaded",
      path: "/api/integrations/hacienda/certificate",
    });

    return NextResponse.json({
      ok: true,
      p12FileName: updated.p12FileName,
      p12SizeBytes: updated.p12SizeBytes,
      p12UploadedAt: updated.p12UploadedAt,
      hasP12: true,
      hasP12Pin: Boolean(updated.p12PinEnc),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    const session = await requireSession(["OWNER"]);
    await prisma.haciendaConfig.updateMany({
      where: { tenantId: session.tenantId },
      data: {
        p12FileName: "",
        p12SizeBytes: 0,
        p12DataEnc: "",
        p12PinEnc: "",
        p12UploadedAt: null,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
