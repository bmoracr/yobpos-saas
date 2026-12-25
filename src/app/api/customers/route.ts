import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";

const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "El nombre del cliente es requerido."),
  idType: z.enum(["01", "02", "03", "04"]).optional().default("01"),
  taxId: z.string().trim().optional().default(""),
  phone: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  creditLimit: z.number().min(0, "El límite no puede ser negativo.").optional().default(50000),
  notes: z.string().trim().optional().default(""),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "CASHIER"]);
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const customers = await prisma.customer.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      include: {
        creditAccounts: {
          where: { status: "OPEN" },
          select: { type: true, balanceAmount: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const formatted = customers
      .map((c) => {
        const openFiadoBalance = round2(
          c.creditAccounts
            .filter((a) => a.type === "FIADO")
            .reduce((s, a) => s + a.balanceAmount, 0)
        );
        const openApartadoBalance = round2(
          c.creditAccounts
            .filter((a) => a.type === "APARTADO")
            .reduce((s, a) => s + a.balanceAmount, 0)
        );
        return {
          id: c.id,
          name: c.name,
          idType: c.idType,
          taxId: c.taxId,
          phone: c.phone,
          email: c.email,
          creditLimit: c.creditLimit,
          notes: c.notes,
          openFiadoBalance,
          openApartadoBalance,
          openAccountsCount: c.creditAccounts.length,
          createdAt: c.createdAt,
        };
      })
      .filter((c) => {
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
    const customer = await prisma.customer.create({
      data: {
        tenantId: session.tenantId,
        name: d.name,
        idType: d.idType,
        taxId: d.taxId.replace(/\D/g, "") || d.taxId,
        phone: d.phone,
        email: d.email,
        creditLimit: round2(d.creditLimit),
        notes: d.notes,
      },
    });

    return NextResponse.json(
      {
        customer: {
          ...customer,
          openFiadoBalance: 0,
          openApartadoBalance: 0,
          openAccountsCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
