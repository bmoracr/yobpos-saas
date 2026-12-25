import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plan-guard";
import { getPaymentMethodLabel } from "@/lib/constants";
import { round2 } from "@/lib/format";
import { recordAuditLog } from "@/lib/audit";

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

    const account = await prisma.creditAccount.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { customer: { select: { name: true } } },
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
    const methodLabel = getPaymentMethodLabel(parsed.data.methodCode);

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.creditPayment.create({
        data: {
          tenantId: session.tenantId,
          accountId: account.id,
          userId: session.userId,
          amount,
          methodCode: parsed.data.methodCode,
          methodLabel,
          reference: parsed.data.reference,
          note: parsed.data.note || "Abono recibido",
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
            select: { id: true, name: true, phone: true, taxId: true, creditLimit: true },
          },
          payments: {
            include: { user: { select: { name: true } } },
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
      action: "CREDIT_PAYMENT",
      entityType: "CREDIT_ACCOUNT",
      entityId: account.id,
      summary: `Registró abono de ₡${amount} (${methodLabel}) a ${account.type} de ${account.customer.name}. Saldo restante: ₡${nextStatus === "PAID" ? 0 : nextBalance}`,
      severity: "INFO",
      amountCrc: amount,
      before: { balanceAmount: account.balanceAmount, status: account.status },
      after: { balanceAmount: nextStatus === "PAID" ? 0 : nextBalance, status: nextStatus },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
