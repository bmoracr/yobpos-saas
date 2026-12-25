import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { getCashSessionSummary } from "@/lib/cash-register-calc";

const openRegisterSchema = z.object({
  openingAmount: z.number().min(0, "El fondo inicial no puede ser negativo."),
  notes: z.string().trim().optional().default(""),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);

    const openRecord = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    });

    const activeShift = openRecord
      ? await getCashSessionSummary(openRecord.id, session.tenantId)
      : null;

    const history = await prisma.cashRegisterSession.findMany({
      where: { tenantId: session.tenantId, status: "CLOSED" },
      include: {
        user: { select: { name: true } },
        _count: { select: { sales: true } },
      },
      orderBy: { closedAt: "desc" },
      take: 15,
    });

    return NextResponse.json({ activeShift, history });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const body = await request.json();
    const parsed = openRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existingOpen = await prisma.cashRegisterSession.findFirst({
      where: { tenantId: session.tenantId, status: "OPEN" },
    });
    if (existingOpen) {
      return NextResponse.json(
        { error: "Ya existe un turno de caja abierto para este comercio." },
        { status: 409 }
      );
    }

    const created = await prisma.cashRegisterSession.create({
      data: {
        tenantId: session.tenantId,
        userId: session.userId,
        status: "OPEN",
        openingAmount: round2(parsed.data.openingAmount),
        notes: parsed.data.notes,
      },
    });

    const activeShift = await getCashSessionSummary(created.id, session.tenantId);
    return NextResponse.json({ activeShift }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
