import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { getPaymentMethodLabel } from "@/lib/constants";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";
import { getCashSessionSummary } from "@/lib/cash-register-calc";

const paymentSchema = z.object({
  amount: z.number().positive("El abono debe ser mayor a 0."),
  methodCode: z.enum(["01", "02", "04", "06", "99"]).optional().default("01"),
  reference: z.string().trim().optional().default(""),
  note: z.string().trim().optional().default(""),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const denied = assertPlanFeature(session, "CREDIT_LAYAWAY");
    if (denied) return denied;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const openShift = await prisma.cashRegisterSession.findFirst({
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
            "No tienes una caja abierta asignada a tu usuario. Para cobrar abonos o cancelaciones, un Supervisor debe abrir tu caja primero.",
        },
        { status: 400 }
      );
    }

    const account = await prisma.creditAccount.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { customer: { select: { id: true, name: true } } },
    });
    if (!account) {
      return NextResponse.json({ error: "Cuenta no encontrada." }, { status: 404 });
    }
    if (account.status !== "OPEN") {
      return NextResponse.json(
        { error: "Esta cuenta ya está cancelada o liquidada." },
        { status: 409 }
      );
    }

    const amount = round2(parsed.data.amount);
    if (amount > account.balanceAmount + 0.01) {
      return NextResponse.json(
        {
          error: `El abono (₡${amount.toLocaleString("es-CR")}) supera el saldo pendiente (₡${account.balanceAmount.toLocaleString("es-CR")}).`,
        },
        { status: 400 }
      );
    }

    const nextPaid = round2(account.paidAmount + amount);
    const nextBalance = Math.max(0, round2(account.totalAmount - nextPaid));
    const nextStatus = nextBalance <= 0.01 ? "PAID" : "OPEN";
    const paymentKind = nextStatus === "PAID" ? "SETTLEMENT" : "PARTIAL";
    const cashCategory =
      paymentKind === "SETTLEMENT" ? "CREDIT_SETTLEMENT" : "CREDIT_PAYMENT";
    const methodLabel = getPaymentMethodLabel(parsed.data.methodCode);
    const kindLabel = account.type === "FIADO" ? "fiado" : "apartado";

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.creditPayment.create({
        data: {
          tenantId: session.tenantId,
          accountId: account.id,
          userId: session.userId,
          sessionId: openShift.id,
          paymentKind,
          amount,
          methodCode: parsed.data.methodCode,
          methodLabel,
          reference: parsed.data.reference,
          note:
            parsed.data.note ||
            (paymentKind === "SETTLEMENT"
              ? `Cancelación total de ${kindLabel}`
              : `Abono parcial a ${kindLabel}`),
        },
        include: {
          user: { select: { name: true } },
          session: { select: { id: true, registerLabel: true } },
        },
      });

      await tx.cashMovement.create({
        data: {
          tenantId: session.tenantId,
          sessionId: openShift.id,
          userId: session.userId,
          type: "IN",
          category: cashCategory,
          methodCode: parsed.data.methodCode,
          creditPaymentId: payment.id,
          amount,
          reason: `${paymentKind === "SETTLEMENT" ? "Cancelación" : "Abono"} de ${kindLabel} (${methodLabel}) — ${account.customer.name}`,
        },
      });

      const updatedAccount = await tx.creditAccount.update({
        where: { id: account.id },
        data: {
          paidAmount: nextPaid,
          balanceAmount: nextStatus === "PAID" ? 0 : nextBalance,
          status: nextStatus,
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
          payments: {
            include: {
              user: { select: { name: true } },
              session: { select: { id: true, registerLabel: true } },
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      return { payment, account: updatedAccount };
    });

    await recordAuditLog({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action:
        paymentKind === "SETTLEMENT" ? "CREDIT_SETTLEMENT" : "CREDIT_PAYMENT",
      entityType: "CREDIT_ACCOUNT",
      entityId: account.id,
      summary: `${paymentKind === "SETTLEMENT" ? "Canceló" : "Registró abono en"} ${kindLabel} de ${account.customer.name} por ₡${amount} (${methodLabel}) en ${openShift.registerLabel}. Saldo restante: ₡${nextStatus === "PAID" ? 0 : nextBalance}`,
      severity: "INFO",
      amountCrc: amount,
      before: { balanceAmount: account.balanceAmount, status: account.status },
      after: {
        balanceAmount: nextStatus === "PAID" ? 0 : nextBalance,
        status: nextStatus,
        paymentKind,
        cashSessionId: openShift.id,
      },
    });

    const activeShift = await getCashSessionSummary(openShift.id, session.tenantId);
    return NextResponse.json({ ...result, activeShift }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
