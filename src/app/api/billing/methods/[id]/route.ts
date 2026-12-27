import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";

const patchMethodSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  holderName: z.string().trim().max(120).optional(),
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchMethodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existing = await prisma.tenantPaymentMethod.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Método de pago no encontrado." },
        { status: 404 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      if (d.isDefault) {
        await tx.tenantPaymentMethod.updateMany({
          where: { tenantId: session.tenantId },
          data: { isDefault: false },
        });
      }
      return tx.tenantPaymentMethod.update({
        where: { id },
        data: {
          ...(d.label !== undefined ? { label: d.label } : {}),
          ...(d.holderName !== undefined ? { holderName: d.holderName } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.isDefault !== undefined ? { isDefault: d.isDefault } : {}),
          ...(d.isActive === false && existing.isDefault ? { isDefault: false } : {}),
        },
      });
    });

    return NextResponse.json({ method: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER"]);
    const { id } = await context.params;

    const existing = await prisma.tenantPaymentMethod.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Método de pago no encontrado." },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.tenantPaymentMethod.delete({ where: { id } });

      // Si eliminó el predeterminado, reasignar automáticamente otro método activo
      if (existing.isDefault) {
        const replacement = await tx.tenantPaymentMethod.findFirst({
          where: { tenantId: session.tenantId, isActive: true },
          orderBy: { createdAt: "desc" },
        });
        if (replacement) {
          await tx.tenantPaymentMethod.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
        }
      }
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
