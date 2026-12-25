import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, createSessionToken, setSessionCookie } from "@/lib/auth";

const demoSchema = z.object({
  tenant: z.enum(["pulperia", "ropa"]),
});

export async function POST(request: Request) {
  try {
    if (process.env.ALLOW_DEMO_LOGIN === "false") {
      return NextResponse.json(
        { error: "El acceso demo está deshabilitado en este entorno." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = demoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Demo inválido." }, { status: 400 });
    }

    const emails =
      parsed.data.tenant === "pulperia"
        ? ["pulperia@yobpos.cr", "pulperia@ticopos.cr"]
        : ["ropa@yobpos.cr", "ropa@ticopos.cr"];

    const user = await prisma.user.findFirst({
      where: { email: { in: emails }, isActive: true },
      include: { tenant: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Cuenta de demostración no disponible." },
        { status: 404 }
      );
    }

    const token = await createSessionToken({
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email || user.username || "",
    });
    await setSessionCookie(token);

    return NextResponse.json({
      ok: true,
      tenantName: user.tenant.name,
      redirectTo: "/app/pos",
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
