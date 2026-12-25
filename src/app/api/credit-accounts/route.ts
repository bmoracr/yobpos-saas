import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { getPaymentMethodLabel } from "@/lib/constants";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";

const accountItemSchema = z.object({
  productId: z.string().optional(),
  variantId: z.string().nullable().optional(),
  name: z.string().trim().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
});

const createAccountSchema = z.object({
  customerId: z.string().min(1, "Seleccione un cliente."),
  type: z.enum(["FIADO", "APARTADO"]),
  description: z.string().trim().optional().default(""),
  totalAmount: z.number().positive("El monto total debe ser mayor a 0."),
  initialPayment: z.number().min(0).optional().default(0),
  methodCode: z.enum(["01", "02", "04", "06", "99"]).optional().default("01"),
  reference: z.string().trim().optional().default(""),
  dueDate: z.string().optional().nullable(),
  items: z.array(accountItemSchema).optional().default([]),
});

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "";
    const status = searchParams.get("status") || "";
    const customerId = searchParams.get("customerId") || "";
    const format = (searchParams.get("format") || "").toLowerCase();

    const accounts = await prisma.creditAccount.findMany({
      where: {
        tenantId: session.tenantId,
        ...(type === "FIADO" || type === "APARTADO" ? { type } : {}),
        ...(status === "OPEN" || status === "PAID" || status === "CANCELLED"
          ? { status }
          : {}),
        ...(customerId ? { customerId } : {}),
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            taxId: true,
            creditLimit: true,
            maxBalance: true,
            creditEnabled: true,
            creditSuspendedReason: true,
          },
        },
        user: { select: { name: true } },
        payments: {
          include: {
            user: { select: { name: true } },
            session: { select: { id: true, registerLabel: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });

    if (format === "csv") {
      const headers = [
        "Cliente",
        "Cedula",
        "Telefono",
        "Tipo",
        "Estado",
        "Detalle",
        "Total",
        "Abonado",
        "SaldoPendiente",
        "FechaCreacion",
        "FechaVencimiento",
        "RegistradoPor",
      ];
      const rows = accounts.map((a) => [
        a.customer.name,
        a.customer.taxId,
        a.customer.phone,
        a.type,
        a.status,
        a.description,
        a.totalAmount,
        a.paidAmount,
        a.balanceAmount,
        a.createdAt.toISOString(),
        a.dueDate ? a.dueDate.toISOString() : "",
        a.user?.name || "Usuario",
      ]);
      const csv =
        "\uFEFF" +
        [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-cuentas-por-cobrar.csv"`,
        },
      });
    }

    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    let openFiadoTotal = 0;
    let openApartadoTotal = 0;
    let totalCollected = 0;
    let overdueCount = 0;
    let overdueTotal = 0;
    let dueSoonTotal = 0;
    let currentTotal = 0;
    const customerIdsWithBalance = new Set<string>();

    const formatted = accounts.map((a) => {
      totalCollected = round2(totalCollected + a.paidAmount);
      if (a.status === "OPEN") {
        customerIdsWithBalance.add(a.customerId);
        if (a.type === "FIADO") openFiadoTotal = round2(openFiadoTotal + a.balanceAmount);
        if (a.type === "APARTADO") {
          openApartadoTotal = round2(openApartadoTotal + a.balanceAmount);
        }
        if (a.dueDate) {
          const diff = a.dueDate.getTime() - now;
          if (diff < 0) {
            overdueCount += 1;
            overdueTotal = round2(overdueTotal + a.balanceAmount);
          } else if (diff <= sevenDaysMs) {
            dueSoonTotal = round2(dueSoonTotal + a.balanceAmount);
          } else {
            currentTotal = round2(currentTotal + a.balanceAmount);
          }
        } else {
          currentTotal = round2(currentTotal + a.balanceAmount);
        }
      }
      let items: unknown[] = [];
      try {
        items = JSON.parse(a.itemsJson || "[]");
      } catch {
        items = [];
      }
      return {
        id: a.id,
        type: a.type,
        status: a.status,
        description: a.description,
        totalAmount: a.totalAmount,
        paidAmount: a.paidAmount,
        balanceAmount: a.balanceAmount,
        dueDate: a.dueDate,
        createdAt: a.createdAt,
        items,
        customer: a.customer,
        createdBy: a.user?.name || "Usuario",
        payments: a.payments,
      };
    });

    return NextResponse.json({
      accounts: formatted,
      summary: {
        openFiadoTotal,
        openApartadoTotal,
        totalCollected,
        customersWithBalance: customerIdsWithBalance.size,
        overdueCount,
        overdueTotal,
        dueSoonTotal,
        currentTotal,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const denied = assertPlanFeature(session, "CREDIT_LAYAWAY");
    if (denied) return denied;

    const body = await request.json();
    const parsed = createAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const totalAmount = round2(d.totalAmount);
    const initialPayment = round2(d.initialPayment);
    if (initialPayment > totalAmount) {
      return NextResponse.json(
        { error: "La prima / abono inicial no puede ser mayor al total." },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.findFirst({
      where: { id: d.customerId, tenantId: session.tenantId, isActive: true },
      include: {
        creditAccounts: {
          where: { status: "OPEN", type: "FIADO" },
          select: { balanceAmount: true },
        },
      },
    });
    if (!customer) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    if (d.type === "FIADO" && !customer.creditEnabled) {
      return NextResponse.json(
        {
          error: `El crédito de ${customer.name} está suspendido${customer.creditSuspendedReason ? `: ${customer.creditSuspendedReason}` : "."}`,
        },
        { status: 403 }
      );
    }

    const balanceAmount = round2(totalAmount - initialPayment);
    const effectiveCap =
      customer.maxBalance !== null && customer.maxBalance > 0
        ? Math.min(
            customer.creditLimit > 0 ? customer.creditLimit : customer.maxBalance,
            customer.maxBalance
          )
        : customer.creditLimit;

    if (d.type === "FIADO" && effectiveCap > 0) {
      const currentFiado = round2(
        customer.creditAccounts.reduce((s, a) => s + a.balanceAmount, 0)
      );
      if (currentFiado + balanceAmount > effectiveCap + 0.01) {
        return NextResponse.json(
          {
            error: `El fiado excede el tope de crédito de ${customer.name} (máximo permitido: ₡${effectiveCap.toLocaleString("es-CR")}, saldo actual: ₡${currentFiado.toLocaleString("es-CR")}).`,
          },
          { status: 400 }
        );
      }
    }

    // Si hay prima / abono inicial, debe haber caja abierta para contabilizar el ingreso.
    let openShift: { id: string; registerLabel: string } | null = null;
    if (initialPayment > 0) {
      openShift = await prisma.cashRegisterSession.findFirst({
        where: {
          tenantId: session.tenantId,
          userId: session.userId,
          status: "OPEN",
        },
        select: { id: true, registerLabel: true },
        orderBy: { openedAt: "desc" },
      });
      if (!openShift) {
        return NextResponse.json(
          {
            error:
              "No tienes una caja abierta asignada a tu usuario para recibir la prima o abono inicial. Solicita apertura de tu caja o registra el fiado con prima ₡0.",
          },
          { status: 400 }
        );
      }
    }

    const dueDate = d.dueDate ? new Date(`${d.dueDate}T23:59:59-06:00`) : null;
    const methodLabel = getPaymentMethodLabel(d.methodCode);
    const status = balanceAmount <= 0.01 ? "PAID" : "OPEN";
    const paymentKind = status === "PAID" ? "SETTLEMENT" : "INITIAL";
    const cashCategory =
      status === "PAID" ? "CREDIT_SETTLEMENT" : "CREDIT_PAYMENT";

    const account = await prisma.$transaction(async (tx) => {
      const created = await tx.creditAccount.create({
        data: {
          tenantId: session.tenantId,
          customerId: customer.id,
          userId: session.userId,
          type: d.type,
          status,
          description:
            d.description ||
            (d.items.length > 0
              ? d.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")
              : d.type === "FIADO"
                ? "Compra al crédito (fiado)"
                : "Apartado de mercadería"),
          totalAmount,
          paidAmount: initialPayment,
          balanceAmount: status === "PAID" ? 0 : balanceAmount,
          dueDate: dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null,
          itemsJson: JSON.stringify(d.items),
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              phone: true,
              taxId: true,
              creditLimit: true,
              maxBalance: true,
              creditEnabled: true,
            },
          },
          payments: true,
        },
      });

      if (initialPayment > 0 && openShift) {
        const initialPay = await tx.creditPayment.create({
          data: {
            tenantId: session.tenantId,
            accountId: created.id,
            userId: session.userId,
            sessionId: openShift.id,
            paymentKind,
            amount: initialPayment,
            methodCode: d.methodCode,
            methodLabel,
            reference: d.reference,
            note: d.type === "APARTADO" ? "Prima inicial de apartado" : "Abono inicial",
          },
        });

        await tx.cashMovement.create({
          data: {
            tenantId: session.tenantId,
            sessionId: openShift.id,
            userId: session.userId,
            type: "IN",
            category: cashCategory,
            methodCode: d.methodCode,
            creditPaymentId: initialPay.id,
            amount: initialPayment,
            reason: `${status === "PAID" ? "Cancelación" : "Abono inicial"} de ${d.type === "FIADO" ? "fiado" : "apartado"} (${methodLabel}) — ${customer.name}`,
          },
        });
      }

      for (const item of d.items) {
        if (!item.productId) continue;
        const dbProd = await tx.product.findFirst({
          where: { id: item.productId, tenantId: session.tenantId, isActive: true },
        });
        if (!dbProd) continue;
        if (item.variantId) {
          await tx.productVariant.updateMany({
            where: { id: item.variantId, tenantId: session.tenantId },
            data: { stock: { decrement: item.quantity } },
          });
        }
        await tx.product.update({
          where: { id: dbProd.id },
          data: { stock: { decrement: item.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            tenantId: session.tenantId,
            productId: dbProd.id,
            variantId: item.variantId || null,
            userId: session.userId,
            customerId: customer.id,
            type: d.type === "FIADO" ? "CREDIT_SALE" : "LAYAWAY",
            referenceType: "CREDIT_ACCOUNT",
            referenceId: created.id,
            quantityDelta: -item.quantity,
            unitCost: dbProd.cost,
            note: `${d.type === "FIADO" ? "Salida por fiado" : "Salida por apartado"} — ${customer.name}`,
          },
        });
      }

      return created;
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: "CREDIT_ACCOUNT_CREATED",
      entityType: "CREDIT_ACCOUNT",
      entityId: account.id,
      summary: `Registró ${d.type === "FIADO" ? "fiado" : "apartado"} de ₡${totalAmount} a ${customer.name} (prima: ₡${initialPayment}, saldo: ₡${balanceAmount})`,
      severity: balanceAmount >= 25000 ? "WARN" : "INFO",
      amountCrc: totalAmount,
      after: {
        type: d.type,
        totalAmount,
        initialPayment,
        balanceAmount,
        itemsCount: d.items.length,
        cashSessionId: openShift?.id || null,
      },
    });

    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
