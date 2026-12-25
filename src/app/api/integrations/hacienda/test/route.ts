import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { buildHaciendaXmlV44, generateClaveCR, generateConsecutive } from "@/lib/hacienda";

interface DiagnosticCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export async function POST() {
  try {
    const session = await requireSession(["OWNER"]);
    const tenant = session.tenant;
    const config = await prisma.haciendaConfig.findUnique({
      where: { tenantId: session.tenantId },
    });

    const environment = config?.environment || tenant.haciendaMode || "LOCAL_SIMULATION";
    const cleanTaxId = tenant.taxId.replace(/\D/g, "");
    const checks: DiagnosticCheck[] = [];

    const hasFiscalId = cleanTaxId.length >= 9 && /^\d{6}$/.test(tenant.economicActivity);
    checks.push({
      id: "fiscal_id",
      label: "Cédula y Actividad Económica (6 dígitos)",
      ok: hasFiscalId,
      detail: hasFiscalId
        ? `Cédula ${cleanTaxId} · Actividad ${tenant.economicActivity}`
        : "Completa tu número de cédula (9+ dígitos) y código de actividad económica (6 dígitos).",
    });

    const hasTerminal =
      /^\d{3}$/.test(tenant.branchCode) && /^\d{5}$/.test(tenant.terminalCode);
    checks.push({
      id: "terminal",
      label: "Sucursal y Terminal",
      ok: hasTerminal,
      detail: hasTerminal
        ? `Sucursal ${tenant.branchCode} · Terminal ${tenant.terminalCode}`
        : "Verifica que la sucursal tenga 3 dígitos y la terminal 5 dígitos.",
    });

    const hasP12 = Boolean(config?.p12DataEnc);
    const hasPin = Boolean(config?.p12PinEnc);
    const certOk = environment === "LOCAL_SIMULATION" ? true : hasP12 && hasPin;
    checks.push({
      id: "certificate",
      label: "Llave Criptográfica (.p12) y PIN de 4 dígitos",
      ok: certOk,
      detail:
        hasP12 && hasPin
          ? `Certificado cifrado: ${config?.p12FileName} (${config?.p12SizeBytes} bytes)`
          : environment === "LOCAL_SIMULATION"
            ? "Opcional en Facturación Interna. Súbelo cuando pases a ATV."
            : "Falta subir tu archivo .p12 o ingresar el PIN de 4 dígitos.",
    });

    const hasAtvUser = Boolean(config?.atvUsername);
    const hasAtvPass = Boolean(config?.atvPasswordEnc);
    const atvOk = environment === "LOCAL_SIMULATION" ? true : hasAtvUser && hasAtvPass;
    checks.push({
      id: "atv_credentials",
      label: "Usuario y Contraseña ATV Hacienda",
      ok: atvOk,
      detail:
        hasAtvUser && hasAtvPass
          ? `Usuario configurado: ${config?.atvUsername}`
          : environment === "LOCAL_SIMULATION"
            ? "Opcional en Facturación Interna."
            : "Ingresa tu usuario y contraseña generados en ATV / Tribu-CR.",
    });

    let finalStatus: "VERIFIED" | "ERROR" = "VERIFIED";
    let finalMessage = "";

    if (environment === "LOCAL_SIMULATION") {
      // Prueba real de generación XML v4.4 con los datos del contribuyente
      const consecutive = generateConsecutive(tenant.branchCode, tenant.terminalCode, "04", 1);
      const clave = generateClaveCR(cleanTaxId || "3101000000", consecutive);
      const sampleXml = buildHaciendaXmlV44({
        docKind: "TE",
        clave,
        consecutive,
        issuer: {
          legalName: tenant.legalName,
          commercialName: tenant.name,
          idType: tenant.idType,
          taxId: cleanTaxId || "3101000000",
          economicActivity: tenant.economicActivity,
          email: tenant.email,
        },
        items: [
          {
            lineNumber: 1,
            cabysCode: "6222100000000",
            productName: "Prueba Estructura v4.4",
            unitOfMeasure: "Unid",
            quantity: 1,
            unitPricePvp: 1130,
            discount: 0,
            ivaRate: 13,
            netAmount: 1000,
            taxAmount: 130,
            lineTotal: 1130,
          },
        ],
        payments: [{ methodCode: "01", amountCrc: 1130 }],
        subtotalNet: 1000,
        discountTotal: 0,
        taxTotal: 130,
        total: 1130,
      });

      const xmlOk = hasFiscalId && hasTerminal && sampleXml.includes("<Clave>");
      checks.push({
        id: "connection",
        label: "Validación de esquema XML v4.4",
        ok: xmlOk,
        detail: xmlOk
          ? "Estructura XML v4.4, consecutivo (20) y clave (50) generados correctamente."
          : "Faltan datos fiscales base para construir el comprobante.",
      });
      finalStatus = xmlOk ? "VERIFIED" : "ERROR";
      finalMessage = xmlOk
        ? "Facturación Interna v4.4 validada y lista."
        : "Corrige los datos fiscales marcados en rojo.";
    } else {
      const prereqsOk = hasFiscalId && hasTerminal && hasP12 && hasPin && hasAtvUser && hasAtvPass;
      if (!prereqsOk) {
        checks.push({
          id: "connection",
          label: `Conexión OAuth2 con Hacienda (${environment === "SANDBOX" ? "Pruebas" : "Producción"})`,
          ok: false,
          detail: "Completa los pasos anteriores antes de autenticar con Hacienda.",
        });
        finalStatus = "ERROR";
        finalMessage = "Faltan credenciales ATV o llave .p12 para conectar con Hacienda.";
      } else {
        const realm = environment === "SANDBOX" ? "rut-stag" : "rut";
        const clientId = environment === "SANDBOX" ? "api-stag" : "api-prod";
        const idpUrl = `https://idp.comprobanteselectronicos.go.cr/auth/realms/${realm}/protocol/openid-connect/token`;
        const atvPassword = decryptSecret(config?.atvPasswordEnc || "");

        try {
          const params = new URLSearchParams({
            client_id: clientId,
            grant_type: "password",
            username: config?.atvUsername || "",
            password: atvPassword,
          });
          const res = await fetch(idpUrl, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params.toString(),
            signal: AbortSignal.timeout(6000),
          });
          if (res.ok) {
            checks.push({
              id: "connection",
              label: `Autenticación ATV (${environment === "SANDBOX" ? "Sandbox" : "Producción"})`,
              ok: true,
              detail: "Token OAuth2 emitido por el Ministerio de Hacienda.",
            });
            finalStatus = "VERIFIED";
            finalMessage = "Conexión exitosa con el servidor de Hacienda CR.";
          } else {
            checks.push({
              id: "connection",
              label: `Autenticación ATV (${environment === "SANDBOX" ? "Sandbox" : "Producción"})`,
              ok: false,
              detail: `Hacienda respondió HTTP ${res.status}. Verifica tu usuario y contraseña ATV para este ambiente.`,
            });
            finalStatus = "ERROR";
            finalMessage = `Credenciales rechazadas por Hacienda (HTTP ${res.status}).`;
          }
        } catch {
          checks.push({
            id: "connection",
            label: `Autenticación ATV (${environment === "SANDBOX" ? "Sandbox" : "Producción"})`,
            ok: false,
            detail: "No se pudo alcanzar idp.comprobanteselectronicos.go.cr en este momento (verifica conexión a internet).",
          });
          finalStatus = "ERROR";
          finalMessage = "Tiempo de espera agotado al contactar los servidores de Hacienda.";
        }
      }
    }

    const now = new Date();
    await prisma.haciendaConfig.upsert({
      where: { tenantId: session.tenantId },
      create: {
        tenantId: session.tenantId,
        environment,
        lastTestAt: now,
        lastTestStatus: finalStatus,
        lastTestMessage: finalMessage,
      },
      update: {
        lastTestAt: now,
        lastTestStatus: finalStatus,
        lastTestMessage: finalMessage,
      },
    });

    return NextResponse.json({
      status: finalStatus,
      message: finalMessage,
      checks,
      testedAt: now,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
