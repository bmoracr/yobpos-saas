import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { parseSupplierInvoiceXml } from "@/lib/supplier-xml";

const parseSchema = z.object({
  xmlContent: z.string().min(20, "Contenido XML vacío o inválido."),
  fileName: z.string().optional().default("factura-proveedor.xml"),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "MANAGER", "INVENTORY"]);
    const body = await request.json();
    const parsed = parseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "XML inválido." },
        { status: 400 }
      );
    }

    const invoice = parseSupplierInvoiceXml(parsed.data.xmlContent);
    const products = await prisma.product.findMany({
      where: { tenantId: session.tenantId, isActive: true },
      select: { id: true, name: true, sku: true, barcode: true, cabysCode: true, cost: true, stock: true },
    });

    const items = invoice.items.map((line) => {
      const descLower = line.description.toLowerCase();
      const matched =
        products.find(
          (p) =>
            (line.cabysCode && p.cabysCode === line.cabysCode && p.name.toLowerCase().includes(descLower.split(" ")[0] || "")) ||
            (p.sku && descLower.includes(p.sku.toLowerCase())) ||
            (p.barcode && descLower.includes(p.barcode.toLowerCase()))
        ) ||
        products.find((p) => {
          const words = p.name.toLowerCase().split(" ").filter((w) => w.length >= 4);
          return words.length > 0 && words.every((w) => descLower.includes(w));
        }) ||
        null;

      return {
        ...line,
        suggestedProductId: matched?.id || "",
        suggestedProductName: matched?.name || "",
      };
    });

    return NextResponse.json({
      invoice: {
        ...invoice,
        xmlFilename: parsed.data.fileName,
        items,
      },
      catalogProducts: products,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("XML")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiErrorResponse(error);
  }
}
