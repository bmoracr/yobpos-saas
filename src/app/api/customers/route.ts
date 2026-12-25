import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";

const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "El nombre del cliente es requerido."),
  idType: z.enum(["01", "02", "03", "04"]).optional().default("01"),
  taxId: z.string().trim().optional().default(""),
  phone: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  creditLimit: z.number().min(0, "El límite no puede ser negativo.").optional().default(50000),
  maxBalance: z.number().min(0, "El saldo máximo no puede ser negativo.").nullable().optional(),
  creditEnabled: z.boolean().optional().default(true),
  creditSuspendedReason: z.string().trim().optional().default(""),
  notes: z.string().trim().optional().default(""),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const withBalanceOnly = searchParams.get("withBalance") === "true";

    const customers = await prisma.customer.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      include: {
        creditAccounts: {
          select: {
            id: true,
            type: true,
            status: true,
            balanceAmount: true,
            paidAmount: true,
            dueDate: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });

    const now = Date.now();
    const formatted = customers
      .map((c) => {
        const openAccounts = c.creditAccounts.filter((a) => a.status === "OPEN");
        const openFiadoBalance = round2(
          openAccounts
            .filter((a) => a.type === "FIADO")
            .reduce((s, a) => s + a.balanceAmount, 0)
        );
        const openApartadoBalance = round2(
          openAccounts
            .filter((a) => a.type === "APARTADO")
            .reduce((s, a) => s + a.balanceAmount, 0)
        );
        const totalOpenBalance = round2(openFiadoBalance + openApartadoBalance);
        const overdueAccounts = openAccounts.filter(
          (a) => a.dueDate && a.dueDate.getTime() < now
        );
        const overdueBalance = round2(
          overdueAccounts.reduce((s, a) => s + a.balanceAmount, 0)
        );
        const totalPaidHistory = round2(
          c.creditAccounts.reduce((s, a) => s + a.paidAmount, 0)
        );

        const effectiveCap =
          c.maxBalance !== null && c.maxBalance > 0
            ? Math.min(c.creditLimit > 0 ? c.creditLimit : c.maxBalance, c.maxBalance)
            : c.creditLimit;
        const availableCredit =
          !c.creditEnabled
            ? 0
            : effectiveCap > 0
              ? Math.max(0, round2(effectiveCap - openFiadoBalance))
              : 0;

        return {
          id: c.id,
          name: c.name,
          idType: c.idType,
          taxId: c.taxId,
          phone: c.phone,
          email: c.email,
          creditLimit: c.creditLimit,
          maxBalance: c.maxBalance,
          creditEnabled: c.creditEnabled,
          creditSuspendedReason: c.creditSuspendedReason,
          availableCredit,
          notes: c.notes,
          openFiadoBalance,
          openApartadoBalance,
          totalOpenBalance,
          overdueBalance,
          overdueCount: overdueAccounts.length,
          openAccountsCount: openAccounts.length,
          totalPaidHistory,
          createdAt: c.createdAt,
        };
      })
      .filter((c) => {
        if (withBalanceOnly && c.totalOpenBalance <= 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.taxId.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q)
        );
      });

    return NextResponse.json({ customers: formatted });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const body = await request.json();
    const parsed = createCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const canAdminCredit = canRole(session.role, "CREDIT_ADMIN");

    const customer = await prisma.customer.create({
      data: {
        tenantId: session.tenantId,
        name: d.name,
        idType: d.idType,
        taxId: d.taxId.replace(/\D/g, "") || d.taxId,
        phone: d.phone,
        email: d.email,
        creditLimit: canAdminCredit ? round2(d.creditLimit) : 50000,
        maxBalance:
          canAdminCredit && d.maxBalance !== null && d.maxBalance !== undefined
            ? round2(d.maxBalance)
            : null,
        creditEnabled: canAdminCredit ? d.creditEnabled : true,
        creditSuspendedReason: canAdminCredit ? d.creditSuspendedReason : "",
        notes: d.notes,
      },
    });

    return NextResponse.json(
      {
        customer: {
          ...customer,
          openFiadoBalance: 0,
          openApartadoBalance: 0,
          totalOpenBalance: 0,
          overdueBalance: 0,
          overdueCount: 0,
          openAccountsCount: 0,
          totalPaidHistory: 0,
          availableCredit: customer.creditEnabled ? customer.creditLimit : 0,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
