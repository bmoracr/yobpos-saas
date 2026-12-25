import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";

const updateCustomerSchema = z.object({
  name: z.string().trim().min(2, "El nombre es requerido.").optional(),
  idType: z.enum(["01", "02", "03", "04"]).optional(),
  taxId: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  creditLimit: z.number().min(0, "El límite no puede ser negativo.").optional(),
  maxBalance: z.number().min(0, "El saldo máximo no puede ser negativo.").nullable().optional(),
  creditEnabled: z.boolean().optional(),
  creditSuspendedReason: z.string().trim().max(240).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const { id } = await context.params;

    const customer = await prisma.customer.findFirst({
      where: { id, tenantId: session.tenantId, isActive: true },
      include: {
        creditAccounts: {
          include: {
            user: { select: { name: true } },
            payments: {
              include: {
                user: { select: { name: true } },
                session: { select: { id: true, registerLabel: true, branchCode: true } },
              },
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        inventoryMovements: {
          include: {
            product: { select: { name: true, sku: true, unitOfMeasure: true } },
            user: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    const salesWhereOr: Array<Record<string, unknown>> = [
      { customerName: customer.name },
    ];
    if (customer.taxId) {
      salesWhereOr.push({ customerTaxId: customer.taxId });
    }

    const sales = await prisma.sale.findMany({
      where: {
        tenantId: session.tenantId,
        OR: salesWhereOr,
      },
      select: {
        id: true,
        consecutive: true,
        docType: true,
        total: true,
        status: true,
        createdAt: true,
        payments: {
          select: { methodCode: true, methodLabel: true, amountCrc: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const now = Date.now();
    let totalCharged = 0;
    let totalPaid = 0;
    let openFiadoBalance = 0;
    let openApartadoBalance = 0;
    let overdueBalance = 0;

    const formattedAccounts = customer.creditAccounts.map((acc) => {
      totalCharged = round2(totalCharged + acc.totalAmount);
      totalPaid = round2(totalPaid + acc.paidAmount);
      if (acc.status === "OPEN") {
        if (acc.type === "FIADO") openFiadoBalance = round2(openFiadoBalance + acc.balanceAmount);
        if (acc.type === "APARTADO") {
          openApartadoBalance = round2(openApartadoBalance + acc.balanceAmount);
        }
        if (acc.dueDate && acc.dueDate.getTime() < now) {
          overdueBalance = round2(overdueBalance + acc.balanceAmount);
        }
      }
      let items: unknown[] = [];
      try {
        items = JSON.parse(acc.itemsJson || "[]");
      } catch {
        items = [];
      }
      return {
        ...acc,
        items,
        createdBy: acc.user?.name || "Usuario",
      };
    });

    const openBalance = round2(openFiadoBalance + openApartadoBalance);
    const effectiveCap =
      customer.maxBalance !== null && customer.maxBalance > 0
        ? Math.min(
            customer.creditLimit > 0 ? customer.creditLimit : customer.maxBalance,
            customer.maxBalance
          )
        : customer.creditLimit;
    const availableCredit = !customer.creditEnabled
      ? 0
      : effectiveCap > 0
        ? Math.max(0, round2(effectiveCap - openFiadoBalance))
        : 0;

    const purchasesTotal = round2(
      sales
        .filter((s) => s.status !== "REFUNDED")
        .reduce((sum, s) => sum + s.total, 0)
    );

    return NextResponse.json({
      customer: {
        id: customer.id,
        name: customer.name,
        idType: customer.idType,
        taxId: customer.taxId,
        phone: customer.phone,
        email: customer.email,
        notes: customer.notes,
        creditLimit: customer.creditLimit,
        maxBalance: customer.maxBalance,
        creditEnabled: customer.creditEnabled,
        creditSuspendedReason: customer.creditSuspendedReason,
        availableCredit,
        createdAt: customer.createdAt,
      },
      summary: {
        totalCharged,
        totalPaid,
        openFiadoBalance,
        openApartadoBalance,
        openBalance,
        overdueBalance,
        purchasesTotal,
        purchasesCount: sales.length,
      },
      creditAccounts: formattedAccounts,
      sales,
      inventoryMovements: customer.inventoryMovements,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const existing = await prisma.customer.findFirst({
      where: { id, tenantId: session.tenantId, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    const d = parsed.data;
    const touchesCreditControls =
      d.creditLimit !== undefined ||
      d.maxBalance !== undefined ||
      d.creditEnabled !== undefined ||
      d.creditSuspendedReason !== undefined;

    if (touchesCreditControls && !canRole(session.role, "CREDIT_ADMIN")) {
      return NextResponse.json(
        {
          error:
            "Solo un Supervisor o Administrador puede modificar límites de crédito o suspender/habilitar el crédito.",
        },
        { status: 403 }
      );
    }

    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.idType !== undefined ? { idType: d.idType } : {}),
        ...(d.taxId !== undefined ? { taxId: d.taxId.replace(/\D/g, "") || d.taxId } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email } : {}),
        ...(d.notes !== undefined ? { notes: d.notes } : {}),
        ...(d.creditLimit !== undefined ? { creditLimit: round2(d.creditLimit) } : {}),
        ...(d.maxBalance !== undefined
          ? { maxBalance: d.maxBalance === null ? null : round2(d.maxBalance) }
          : {}),
        ...(d.creditEnabled !== undefined ? { creditEnabled: d.creditEnabled } : {}),
        ...(d.creditSuspendedReason !== undefined
          ? {
              creditSuspendedReason:
                d.creditEnabled === true ? "" : d.creditSuspendedReason,
            }
          : {}),
      },
    });

    if (touchesCreditControls) {
      await recordAuditLog({
        tenantId: session.tenantId,
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: "CUSTOMER_CREDIT_UPDATED",
        entityType: "CUSTOMER",
        entityId: updated.id,
        summary: `Actualizó crédito de ${updated.name}: límite ₡${updated.creditLimit}, saldo máx ${updated.maxBalance !== null ? `₡${updated.maxBalance}` : "sin tope extra"}, estado ${updated.creditEnabled ? "ACTIVO" : "SUSPENDIDO"}`,
        severity: updated.creditEnabled ? "INFO" : "WARN",
        before: {
          creditLimit: existing.creditLimit,
          maxBalance: existing.maxBalance,
          creditEnabled: existing.creditEnabled,
        },
        after: {
          creditLimit: updated.creditLimit,
          maxBalance: updated.maxBalance,
          creditEnabled: updated.creditEnabled,
          creditSuspendedReason: updated.creditSuspendedReason,
        },
      });
    }

    return NextResponse.json({ customer: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
