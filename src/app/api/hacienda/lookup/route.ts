import { NextResponse } from "next/server";
import { apiErrorResponse, requireSession } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);
    const raw = (searchParams.get("cedula") || "").replace(/\D/g, "");

    if (raw.length < 9 || raw.length > 12) {
      return NextResponse.json(
        {
          found: false,
          message: "Ingrese entre 9 y 12 dígitos (cédula física, jurídica, DIMEX o NITE).",
        },
        { status: 400 }
      );
    }

    const guessedIdType =
      raw.length === 9
        ? "01"
        : raw.length === 10
          ? "02"
          : raw.length === 11 || raw.length === 12
            ? "03"
            : "01";

    try {
      const apiRes = await fetch(
        `https://api.hacienda.go.cr/fe/ae?identificacion=${encodeURIComponent(raw)}`,
        {
          signal: AbortSignal.timeout(4500),
          headers: { Accept: "application/json" },
        }
      );

      if (!apiRes.ok) {
        return NextResponse.json({
          found: false,
          taxId: raw,
          idType: guessedIdType,
          message:
            apiRes.status === 404
              ? "Cédula no encontrada en el padrón de Hacienda. Puedes ingresar el nombre manualmente."
              : "El servicio público de Hacienda no respondió en este momento. Ingresa los datos manualmente.",
        });
      }

      const data = (await apiRes.json()) as {
        nombre?: string;
        tipoIdentificacion?: string;
        actividades?: Array<{
          estado?: string;
          codigo?: string;
          descripcion?: string;
          tipo?: string;
        }>;
      };

      const activities = Array.isArray(data.actividades)
        ? data.actividades.map((a) => ({
            code: a.codigo || "",
            description: a.descripcion || "",
            status: a.estado || "",
            type: a.tipo || "",
          }))
        : [];
      const primaryActivity =
        activities.find((a) => a.status === "A" && a.type === "P") ||
        activities.find((a) => a.status === "A") ||
        activities[0];

      return NextResponse.json({
        found: Boolean(data.nombre),
        taxId: raw,
        idType: data.tipoIdentificacion || guessedIdType,
        name: (data.nombre || "").trim(),
        economicActivity: primaryActivity?.code || "",
        activities,
      });
    } catch {
      return NextResponse.json({
        found: false,
        taxId: raw,
        idType: guessedIdType,
        message:
          "Sin conexión con el padrón de Hacienda en este momento. Puedes continuar escribiendo el nombre manualmente.",
      });
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
