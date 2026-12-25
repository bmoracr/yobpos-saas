import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  hashPassword,
  requireSession,
  verifyPassword,
} from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

const patchUserSchema = z.object({
  role: z.enum(["MANAGER", "INVENTORY", "CASHIER", "ACCOUNTANT"]).optional(),
  isActive: z.boolean().optional(),
  username: z.string().trim().optional(),
  pin: z.string().trim().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const { id } = await context.params;

    if (id === session.userId) {
      return NextResponse.json(
        { error: "No puede modificar o desactivar su propia cuenta." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }

    const target = await prisma.user.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!target) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    if (target.role === "OWNER" || target.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "No se puede modificar la cuenta del Dueño del Negocio." },
        { status: 403 }
      );
    }

    if (
      session.role === "MANAGER" &&
      (target.role === "MANAGER" ||
        target.role === "ACCOUNTANT" ||
        parsed.data.role === "MANAGER" ||
        parsed.data.role === "ACCOUNTANT")
    ) {
      return NextResponse.json(
        {
          error:
            "Como Supervisor solo puedes administrar Cajeros y Encargados de Inventario.",
        },
        { status: 403 }
      );
    }

    let nextUsername = target.username;
    if (parsed.data.username !== undefined) {
      const cleanU = parsed.data.username.trim().toLowerCase();
      if (cleanU && !USERNAME_REGEX.test(cleanU)) {
        return NextResponse.json(
          { error: "Formato de nombre de usuario inválido." },
          { status: 400 }
        );
      }
      if (cleanU && cleanU !== target.username) {
        const collision = await prisma.user.findUnique({ where: { username: cleanU } });
        if (collision) {
          return NextResponse.json(
            { error: "Ese nombre de usuario ya está en uso." },
            { status: 409 }
          );
        }
      }
      nextUsername = cleanU || null;
    }

    let nextPinHash = target.pinHash;
    if (parsed.data.pin !== undefined && parsed.data.pin !== "") {
      if (!/^\d{4}$/.test(parsed.data.pin)) {
        return NextResponse.json(
          { error: "El PIN rápido debe tener exactamente 4 dígitos numéricos." },
          { status: 400 }
        );
      }
      const otherPins = await prisma.user.findMany({
        where: {
          tenantId: session.tenantId,
          id: { not: target.id },
          isActive: true,
          pinHash: { not: "" },
        },
        select: { pinHash: true },
      });
      for (const row of otherPins) {
        if (await verifyPassword(parsed.data.pin, row.pinHash)) {
          return NextResponse.json(
            { error: "Ese PIN ya está asignado a otro usuario del comercio." },
            { status: 409 }
          );
        }
      }
      nextPinHash = await hashPassword(parsed.data.pin);
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        role: parsed.data.role ?? target.role,
        isActive: parsed.data.isActive ?? target.isActive,
        username: nextUsername,
        pinHash: nextPinHash,
      },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        isActive: true,
        pinHash: true,
        createdAt: true,
      },
    });
    const { pinHash: updatedPinHash, ...user } = updated;

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "USER_UPDATED",
      entityType: "USER",
      entityId: user.id,
      summary: `Actualizó cuenta de ${target.name}: rol ${target.role} → ${user.role}, estado ${target.isActive ? "Activo" : "Inactivo"} → ${user.isActive ? "Activo" : "Inactivo"}`,
      severity:
        parsed.data.isActive === false ||
        (parsed.data.role && parsed.data.role !== target.role)
          ? "WARN"
          : "INFO",
      before: {
        role: target.role,
        isActive: target.isActive,
        username: target.username,
      },
      after: {
        role: user.role,
        isActive: user.isActive,
        username: user.username,
      },
    });

    return NextResponse.json({ user: { ...user, hasPin: Boolean(updatedPinHash) } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
