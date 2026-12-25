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

const createUserSchema = z.object({
  name: z.string().trim().min(2, "El nombre es requerido."),
  username: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  password: z.string().min(6, "Contraseña mínima de 6 caracteres."),
  pin: z.string().trim().optional().default(""),
  role: z.enum(["MANAGER", "INVENTORY", "CASHIER", "ACCOUNTANT"]).default("CASHIER"),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const rows = await prisma.user.findMany({
      where: { tenantId: session.tenantId },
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
      orderBy: { createdAt: "asc" },
    });
    const users = rows.map(({ pinHash, ...u }) => ({
      ...u,
      hasPin: Boolean(pinHash),
    }));
    return NextResponse.json({ users });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER"]);
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    if (
      session.role === "MANAGER" &&
      (parsed.data.role === "MANAGER" || parsed.data.role === "ACCOUNTANT")
    ) {
      return NextResponse.json(
        {
          error:
            "Solo el Dueño del Negocio puede crear Supervisores o el acceso de Contador.",
        },
        { status: 403 }
      );
    }

    if (session.subscription && parsed.data.role !== "ACCOUNTANT") {
      const activeUsers = await prisma.user.count({
        where: {
          tenantId: session.tenantId,
          isActive: true,
          role: { not: "ACCOUNTANT" },
        },
      });
      if (activeUsers >= session.subscription.maxUsers) {
        return NextResponse.json(
          {
            error: `Su plan permite máximo ${session.subscription.maxUsers} usuarios operativos activos (el Contador es adicional gratis). Actualice su plan para agregar más personal.`,
          },
          { status: 403 }
        );
      }
    }

    const cleanUsername = parsed.data.username.trim().toLowerCase();
    const cleanEmail = parsed.data.email.trim().toLowerCase();

    if (!cleanUsername && !cleanEmail) {
      return NextResponse.json(
        { error: "Ingresa al menos un nombre de usuario o un correo electrónico." },
        { status: 400 }
      );
    }

    if (cleanUsername && !USERNAME_REGEX.test(cleanUsername)) {
      return NextResponse.json(
        {
          error:
            "El usuario debe tener 3-32 caracteres (solo letras minúsculas, números, punto, guión o guión bajo).",
        },
        { status: 400 }
      );
    }

    if (cleanEmail && !z.string().email().safeParse(cleanEmail).success) {
      return NextResponse.json({ error: "Correo electrónico inválido." }, { status: 400 });
    }

    if (cleanUsername) {
      const existingUsername = await prisma.user.findUnique({
        where: { username: cleanUsername },
      });
      if (existingUsername) {
        return NextResponse.json(
          { error: "Ese nombre de usuario ya está en uso. Elige otro." },
          { status: 409 }
        );
      }
    }

    if (cleanEmail) {
      const existingEmail = await prisma.user.findUnique({
        where: { email: cleanEmail },
      });
      if (existingEmail) {
        return NextResponse.json(
          { error: "Ese correo ya está registrado en el sistema." },
          { status: 409 }
        );
      }
    }

    let pinHash = "";
    if (parsed.data.pin) {
      if (!/^\d{4}$/.test(parsed.data.pin)) {
        return NextResponse.json(
          { error: "El PIN rápido debe tener exactamente 4 dígitos numéricos." },
          { status: 400 }
        );
      }
      const existingPins = await prisma.user.findMany({
        where: { tenantId: session.tenantId, isActive: true, pinHash: { not: "" } },
        select: { pinHash: true },
      });
      for (const row of existingPins) {
        if (await verifyPassword(parsed.data.pin, row.pinHash)) {
          return NextResponse.json(
            { error: "Ese PIN ya está asignado a otro usuario del comercio." },
            { status: 409 }
          );
        }
      }
      pinHash = await hashPassword(parsed.data.pin);
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.user.create({
      data: {
        tenantId: session.tenantId,
        name: parsed.data.name,
        username: cleanUsername || null,
        email: cleanEmail || null,
        passwordHash,
        pinHash,
        role: parsed.data.role,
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
    const { pinHash: createdPinHash, ...user } = created;
    const responseUser = { ...user, hasPin: Boolean(createdPinHash) };

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "USER_CREATED",
      entityType: "USER",
      entityId: user.id,
      summary: `Creó al usuario ${user.name} (${cleanUsername ? `@${cleanUsername}` : cleanEmail}) con rol ${user.role}`,
      severity: "INFO",
      after: {
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    });

    return NextResponse.json({ user: responseUser }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
