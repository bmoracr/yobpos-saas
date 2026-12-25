import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  buildHaciendaXmlV44,
  calculateLineAmounts,
  generateClaveCR,
  generateConsecutive,
} from "../src/lib/hacienda";
import { round2 } from "../src/lib/format";

const prisma = new PrismaClient();

async function resetDatabase() {
  await prisma.auditLog.deleteMany();
  await prisma.productEvent.deleteMany();
  await prisma.supplierPurchase.deleteMany();
  await prisma.creditPayment.deleteMany();
  await prisma.creditAccount.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.inventoryMovement.deleteMany();
  await prisma.creditNote.deleteMany();
  await prisma.salePayment.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.cashMovement.deleteMany();
  await prisma.cashRegisterSession.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
  await prisma.paymentGatewayConfig.deleteMany();
  await prisma.haciendaConfig.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.tenant.deleteMany();
}

async function createSampleSale(params: {
  tenant: {
    id: string;
    name: string;
    legalName: string;
    idType: string;
    taxId: string;
    economicActivity: string;
    email: string;
    branchCode: string;
    terminalCode: string;
    usdExchangeRate: number;
  };
  sessionId: string;
  userId: string;
  docType: "TE" | "FE";
  seqNumber: number;
  createdAt: Date;
  customer?: {
    name: string;
    idType: string;
    taxId: string;
    email: string;
    activity: string;
  };
  lines: Array<{
    productId: string;
    variantId?: string;
    productName: string;
    variantLabel?: string;
    cabysCode: string;
    unitOfMeasure: string;
    quantity: number;
    unitPrice: number;
    ivaRate: number;
    ivaTariffCode: string;
  }>;
  payments: Array<{
    methodCode: "01" | "02" | "04" | "06" | "99";
    methodLabel: string;
    amountCrc: number;
    receivedAmount: number;
    reference?: string;
  }>;
  changeGiven?: number;
}) {
  const docTypeCode = params.docType === "FE" ? "01" : "04";
  const consecutive = generateConsecutive(
    params.tenant.branchCode,
    params.tenant.terminalCode,
    docTypeCode,
    params.seqNumber
  );
  const clave = generateClaveCR(params.tenant.taxId, consecutive, params.createdAt);

  const computedItems = params.lines.map((line, index) => {
    const calc = calculateLineAmounts(line.unitPrice, line.quantity, 0, line.ivaRate);
    return {
      ...line,
      lineNumber: index + 1,
      ...calc,
    };
  });

  const subtotal = round2(computedItems.reduce((acc, i) => acc + i.netAmount, 0));
  const taxTotal = round2(computedItems.reduce((acc, i) => acc + i.taxAmount, 0));
  const total = round2(computedItems.reduce((acc, i) => acc + i.lineTotal, 0));

  const xmlPayload = buildHaciendaXmlV44({
    docKind: params.docType,
    clave,
    consecutive,
    issueDate: params.createdAt,
    issuer: {
      legalName: params.tenant.legalName,
      commercialName: params.tenant.name,
      idType: params.tenant.idType,
      taxId: params.tenant.taxId,
      economicActivity: params.tenant.economicActivity,
      email: params.tenant.email,
    },
    receiver: params.customer
      ? {
          name: params.customer.name,
          idType: params.customer.idType,
          taxId: params.customer.taxId,
          email: params.customer.email,
          activityCode: params.customer.activity,
        }
      : undefined,
    items: computedItems.map((i) => ({
      lineNumber: i.lineNumber,
      cabysCode: i.cabysCode,
      productName: i.variantLabel ? `${i.productName} (${i.variantLabel})` : i.productName,
      unitOfMeasure: i.unitOfMeasure,
      quantity: i.quantity,
      unitPricePvp: i.unitPrice,
      discount: 0,
      ivaRate: i.ivaRate,
      ivaTariffCode: i.ivaTariffCode,
      netAmount: i.netAmount,
      taxAmount: i.taxAmount,
      lineTotal: i.lineTotal,
    })),
    payments: params.payments.map((p) => ({
      methodCode: p.methodCode,
      amountCrc: p.amountCrc,
    })),
    subtotalNet: subtotal,
    discountTotal: 0,
    taxTotal,
    total,
  });

  return prisma.sale.create({
    data: {
      tenantId: params.tenant.id,
      sessionId: params.sessionId,
      userId: params.userId,
      docType: params.docType,
      docTypeCode,
      consecutive,
      clave,
      haciendaStatus: "SIMULATED_ACCEPTED",
      xmlPayload,
      customerName: params.customer?.name ?? "Cliente Contado",
      customerIdType: params.customer?.idType ?? "",
      customerTaxId: params.customer?.taxId ?? "",
      customerEmail: params.customer?.email ?? "",
      customerActivity: params.customer?.activity ?? "",
      subtotal,
      discountTotal: 0,
      taxTotal,
      total,
      currency: "CRC",
      exchangeRate: params.tenant.usdExchangeRate,
      changeGiven: params.changeGiven ?? 0,
      status: "COMPLETED",
      createdAt: params.createdAt,
      items: {
        create: computedItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId ?? null,
          productName: i.productName,
          variantLabel: i.variantLabel ?? "",
          cabysCode: i.cabysCode,
          unitOfMeasure: i.unitOfMeasure,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discount: 0,
          ivaRate: i.ivaRate,
          ivaTariffCode: i.ivaTariffCode,
          netAmount: i.netAmount,
          taxAmount: i.taxAmount,
          lineTotal: i.lineTotal,
        })),
      },
      payments: {
        create: params.payments.map((p) => ({
          methodCode: p.methodCode,
          methodLabel: p.methodLabel,
          amountCrc: p.amountCrc,
          receivedCurrency: "CRC",
          receivedAmount: p.receivedAmount,
          reference: p.reference ?? null,
        })),
      },
    },
  });
}

async function main() {
  console.log("Reiniciando y sembrando datos comerciales para YOB.POS Costa Rica...");
  await resetDatabase();

  const passwordHash = await bcrypt.hash("demo1234", 10);
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  // =========================================================================
  // TENANT 1: PULPERÍA LA ESQUINA
  // =========================================================================
  const pulperia = await prisma.tenant.create({
    data: {
      name: "Pulpería La Esquina",
      legalName: "Abastecedor La Esquina de San José S.R.L.",
      businessType: "PULPERIA",
      idType: "02",
      taxId: "3102845612",
      economicActivity: "471101",
      email: "pulperia@yobpos.cr",
      phone: "2222-4567",
      sinpePhone: "8888-1234",
      province: "San José",
      canton: "Central",
      district: "Zapote",
      address: "Costado sur del parque de Zapote, 50m oeste",
      usdExchangeRate: 515,
      haciendaMode: "LOCAL_SIMULATION",
      branchCode: "001",
      terminalCode: "00001",
      brandColor: "#059669",
      logoInitials: "LE",
      receiptFooter: "¡Gracias por apoyar al comercio local! SINPE: 8888-1234",
      onboardingDismissed: true,
      nextTeSeq: 3,
      nextFeSeq: 2,
      nextNcSeq: 1,
    },
  });

  await prisma.subscription.create({
    data: {
      tenantId: pulperia.id,
      planCode: "PROFESIONAL",
      status: "ACTIVE",
      priceCrc: 22000,
      billingCycle: "MONTHLY",
      paymentProvider: "TILOPAY",
      trialEndsAt: in14Days,
      currentPeriodEnd: in30Days,
      maxUsers: 6,
      maxProducts: 5000,
    },
  });

  const [pinOwner, pinSup, pinInv, pinCash] = await Promise.all([
    bcrypt.hash("1111", 10),
    bcrypt.hash("2222", 10),
    bcrypt.hash("3333", 10),
    bcrypt.hash("4444", 10),
  ]);

  const pulperiaOwner = await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Carlos Méndez (Dueño)",
      username: "carlos.dueno",
      email: "pulperia@yobpos.cr",
      passwordHash,
      pinHash: pinOwner,
      role: "OWNER",
    },
  });

  const cajeroPulperia = await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Sofía Vargas (Cajera)",
      username: "sofia.caja",
      email: "cajero.pulperia@yobpos.cr",
      passwordHash,
      pinHash: pinCash,
      role: "CASHIER",
    },
  });

  const supervisorPulperia = await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Andrea Solís (Supervisor)",
      username: "andrea.sup",
      email: "supervisor.pulperia@yobpos.cr",
      passwordHash,
      pinHash: pinSup,
      role: "MANAGER",
    },
  });

  const inventarioPulperia = await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Luis Mora (Encargado de Inventario)",
      username: "luis.bodega",
      email: "inventario.pulperia@yobpos.cr",
      passwordHash,
      pinHash: pinInv,
      role: "INVENTORY",
    },
  });

  await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Marcela Jiménez (Contador)",
      username: "marcela.conta",
      email: "contador.pulperia@yobpos.cr",
      passwordHash,
      role: "ACCOUNTANT",
    },
  });

  const [catAbarrotes, catLacteos, catBebidas, catGranel, catPanaderia, catLimpieza] =
    await Promise.all([
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Abarrotes", color: "#059669" } }),
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Lácteos y Fríos", color: "#0284c7" } }),
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Bebidas y Snacks", color: "#d97706" } }),
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Granel y Verduras", color: "#16a34a" } }),
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Panadería", color: "#b45309" } }),
      prisma.category.create({ data: { tenantId: pulperia.id, name: "Limpieza", color: "#7c3aed" } }),
    ]);

  const pulperiaProductsData = [
    {
      categoryId: catAbarrotes.id,
      name: "Arroz Tío Pelón 1.8kg",
      description: "Arroz blanco grano entero 99%",
      sku: "PUL-ARR-18",
      barcode: "7441001000011",
      cabysCode: "2316102000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 2150,
      cost: 1750,
      stock: 24,
      minStock: 6,
    },
    {
      categoryId: catAbarrotes.id,
      name: "Frijoles Negros Don Pedro 900g",
      description: "Frijol negro seleccionado canasta básica",
      sku: "PUL-FRI-900",
      barcode: "7441001000028",
      cabysCode: "0170101000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1350,
      cost: 1050,
      stock: 18,
      minStock: 6,
    },
    {
      categoryId: catLacteos.id,
      name: "Leche Dos Pinos Semidescremada 1L",
      description: "Caja UHT larga duración",
      sku: "PUL-LEC-1L",
      barcode: "7441001000035",
      cabysCode: "2211001010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1050,
      cost: 860,
      stock: 30,
      minStock: 8,
    },
    {
      categoryId: catAbarrotes.id,
      name: "Café 1820 Molido 500g",
      description: "Tueste clásico tradicional",
      sku: "PUL-CAF-500",
      barcode: "7441001000042",
      cabysCode: "2391101010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 3200,
      cost: 2650,
      stock: 14,
      minStock: 5,
    },
    {
      categoryId: catPanaderia.id,
      name: "Pan Cuadrado Bimbo Blanco",
      description: "Bolsa mediana 550g",
      sku: "PUL-PAN-01",
      barcode: "7441001000059",
      cabysCode: "2341001000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1850,
      cost: 1480,
      stock: 10,
      minStock: 4,
    },
    {
      categoryId: catAbarrotes.id,
      name: "Cartón de Huevos 15 unid",
      description: "Huevo mediano fresco",
      sku: "PUL-HUE-15",
      barcode: "7441001000066",
      cabysCode: "0231000000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 2400,
      cost: 1950,
      stock: 4,
      minStock: 6, // Alerta stock bajo
    },
    {
      categoryId: catGranel.id,
      name: "Queso Tierno Turrialba (Granel)",
      description: "Venta por peso en kilogramos",
      sku: "PUL-QUE-KG",
      barcode: "2000001",
      cabysCode: "2225101010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "kg",
      allowDecimalQty: true,
      price: 4800,
      cost: 3700,
      stock: 8.5,
      minStock: 2,
    },
    {
      categoryId: catGranel.id,
      name: "Papa Amarilla (Granel)",
      description: "Papa nacional de Cartago por kilo",
      sku: "PUL-PAP-KG",
      barcode: "2000002",
      cabysCode: "0151000000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "kg",
      allowDecimalQty: true,
      price: 1400,
      cost: 950,
      stock: 25,
      minStock: 5,
    },
    {
      categoryId: catBebidas.id,
      name: "Coca-Cola Regular 600ml",
      description: "Botella PET fría",
      sku: "PUL-COC-600",
      barcode: "7441001000080",
      cabysCode: "2449001010100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 950,
      cost: 680,
      stock: 48,
      minStock: 12,
    },
    {
      categoryId: catBebidas.id,
      name: "Galletas Pozuelo Chiky 6-pack",
      description: "Galleta con cobertura de chocolate",
      sku: "PUL-CHI-06",
      barcode: "7441001000097",
      cabysCode: "2342001000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1250,
      cost: 920,
      stock: 22,
      minStock: 6,
    },
    {
      categoryId: catLimpieza.id,
      name: "Jabón Líquido Lavaplatos 750ml",
      description: "Aroma limón concentrado",
      sku: "PUL-JAB-750",
      barcode: "7441001000103",
      cabysCode: "3532201000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1650,
      cost: 1200,
      stock: 3,
      minStock: 5, // Alerta stock bajo
    },
    {
      categoryId: catLacteos.id,
      name: "Bolsa de Hielo 2kg",
      description: "Hielo purificado en cubos",
      sku: "PUL-HIE-2K",
      barcode: "7441001000110",
      cabysCode: "1800000000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      price: 1100,
      cost: 600,
      stock: 15,
      minStock: 5,
    },
  ];

  const pulperiaProducts = await Promise.all(
    pulperiaProductsData.map((p) =>
      prisma.product.create({
        data: {
          tenantId: pulperia.id,
          hasVariants: false,
          ...p,
        },
      })
    )
  );

  const pulperiaSession = await prisma.cashRegisterSession.create({
    data: {
      tenantId: pulperia.id,
      userId: pulperiaOwner.id,
      status: "OPEN",
      openingAmount: 50000,
      openedAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
    },
  });

  await prisma.cashMovement.create({
    data: {
      tenantId: pulperia.id,
      sessionId: pulperiaSession.id,
      userId: pulperiaOwner.id,
      type: "OUT",
      amount: 3500,
      reason: "Pago a proveedor de hielo",
    },
  });

  // 3 ventas demo para Pulpería
  const [arroz, frijoles, leche, cafe, , , queso, , coca, chiky] = pulperiaProducts;

  await createSampleSale({
    tenant: pulperia,
    sessionId: pulperiaSession.id,
    userId: pulperiaOwner.id,
    docType: "TE",
    seqNumber: 1,
    createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
    lines: [
      {
        productId: arroz.id,
        productName: arroz.name,
        cabysCode: arroz.cabysCode,
        unitOfMeasure: arroz.unitOfMeasure,
        quantity: 1,
        unitPrice: arroz.price,
        ivaRate: arroz.ivaRate,
        ivaTariffCode: arroz.ivaTariffCode,
      },
      {
        productId: frijoles.id,
        productName: frijoles.name,
        cabysCode: frijoles.cabysCode,
        unitOfMeasure: frijoles.unitOfMeasure,
        quantity: 2,
        unitPrice: frijoles.price,
        ivaRate: frijoles.ivaRate,
        ivaTariffCode: frijoles.ivaTariffCode,
      },
      {
        productId: coca.id,
        productName: coca.name,
        cabysCode: coca.cabysCode,
        unitOfMeasure: coca.unitOfMeasure,
        quantity: 1,
        unitPrice: coca.price,
        ivaRate: coca.ivaRate,
        ivaTariffCode: coca.ivaTariffCode,
      },
    ],
    payments: [
      {
        methodCode: "01",
        methodLabel: "Efectivo",
        amountCrc: 5800,
        receivedAmount: 10000,
      },
    ],
    changeGiven: 4200,
  });

  await createSampleSale({
    tenant: pulperia,
    sessionId: pulperiaSession.id,
    userId: pulperiaOwner.id,
    docType: "TE",
    seqNumber: 2,
    createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
    lines: [
      {
        productId: queso.id,
        productName: queso.name,
        cabysCode: queso.cabysCode,
        unitOfMeasure: queso.unitOfMeasure,
        quantity: 0.5,
        unitPrice: queso.price,
        ivaRate: queso.ivaRate,
        ivaTariffCode: queso.ivaTariffCode,
      },
      {
        productId: leche.id,
        productName: leche.name,
        cabysCode: leche.cabysCode,
        unitOfMeasure: leche.unitOfMeasure,
        quantity: 2,
        unitPrice: leche.price,
        ivaRate: leche.ivaRate,
        ivaTariffCode: leche.ivaTariffCode,
      },
      {
        productId: chiky.id,
        productName: chiky.name,
        cabysCode: chiky.cabysCode,
        unitOfMeasure: chiky.unitOfMeasure,
        quantity: 1,
        unitPrice: chiky.price,
        ivaRate: chiky.ivaRate,
        ivaTariffCode: chiky.ivaTariffCode,
      },
    ],
    payments: [
      {
        methodCode: "06",
        methodLabel: "SINPE Móvil",
        amountCrc: 5750,
        receivedAmount: 5750,
        reference: "SINPE-994128",
      },
    ],
  });

  await createSampleSale({
    tenant: pulperia,
    sessionId: pulperiaSession.id,
    userId: pulperiaOwner.id,
    docType: "FE",
    seqNumber: 1,
    createdAt: new Date(now.getTime() - 45 * 60 * 1000),
    customer: {
      name: "Soda El Buen Gusto S.A.",
      idType: "02",
      taxId: "3101554433",
      email: "compras@sodaelbuengusto.cr",
      activity: "561001",
    },
    lines: [
      {
        productId: cafe.id,
        productName: cafe.name,
        cabysCode: cafe.cabysCode,
        unitOfMeasure: cafe.unitOfMeasure,
        quantity: 3,
        unitPrice: cafe.price,
        ivaRate: cafe.ivaRate,
        ivaTariffCode: cafe.ivaTariffCode,
      },
      {
        productId: arroz.id,
        productName: arroz.name,
        cabysCode: arroz.cabysCode,
        unitOfMeasure: arroz.unitOfMeasure,
        quantity: 2,
        unitPrice: arroz.price,
        ivaRate: arroz.ivaRate,
        ivaTariffCode: arroz.ivaTariffCode,
      },
    ],
    payments: [
      {
        methodCode: "02",
        methodLabel: "Tarjeta",
        amountCrc: 13900,
        receivedAmount: 13900,
        reference: "AUTH-441820",
      },
    ],
  });

  await prisma.haciendaConfig.create({
    data: {
      tenantId: pulperia.id,
      environment: "LOCAL_SIMULATION",
      lastTestStatus: "VERIFIED",
      lastTestMessage: "Facturación interna activa lista para emitir comprobantes v4.4.",
      lastTestAt: now,
    },
  });

  // Merma y registros iniciales de auditoría antifraude en Pulpería
  await prisma.inventoryMovement.create({
    data: {
      tenantId: pulperia.id,
      productId: leche.id,
      userId: inventarioPulperia.id,
      type: "LOSS",
      quantityDelta: -2,
      unitCost: leche.cost,
      note: "Empaques golpeados en entrega de proveedor",
      createdAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        tenantId: pulperia.id,
        userId: pulperiaOwner.id,
        userName: pulperiaOwner.name,
        userRole: pulperiaOwner.role,
        action: "USER_CREATED",
        entityType: "USER",
        entityId: supervisorPulperia.id,
        summary: "Creó cuenta de Supervisor @andrea.sup",
        severity: "INFO",
        amountCrc: 0,
        createdAt: new Date(now.getTime() - 26 * 60 * 60 * 1000),
      },
      {
        tenantId: pulperia.id,
        userId: inventarioPulperia.id,
        userName: inventarioPulperia.name,
        userRole: inventarioPulperia.role,
        action: "STOCK_LOSS",
        entityType: "PRODUCT",
        entityId: leche.id,
        summary: "Merma/dañado de -2 Unid en Leche Dos Pinos Semidescremada 1L",
        severity: "WARN",
        amountCrc: round2(2 * leche.cost),
        beforeJson: JSON.stringify({ stock: leche.stock + 2 }),
        afterJson: JSON.stringify({ stock: leche.stock, delta: -2, movementType: "LOSS" }),
        createdAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
      },
      {
        tenantId: pulperia.id,
        userId: cajeroPulperia.id,
        userName: cajeroPulperia.name,
        userRole: cajeroPulperia.role,
        action: "CASH_MOVEMENT",
        entityType: "CASH",
        entityId: pulperiaSession.id,
        summary: "Retiro de efectivo de ₡12000: Pago hielo repartidor",
        severity: "WARN",
        amountCrc: 12000,
        afterJson: JSON.stringify({ type: "OUT", amount: 12000, reason: "Pago hielo repartidor" }),
        createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
      },
      {
        tenantId: pulperia.id,
        userId: cajeroPulperia.id,
        userName: cajeroPulperia.name,
        userRole: cajeroPulperia.role,
        action: "CASH_CLOSE",
        entityType: "CASH",
        entityId: pulperiaSession.id,
        summary: "Cerró caja turno anterior con faltante de ₡1500",
        severity: "ALERT",
        amountCrc: -1500,
        beforeJson: JSON.stringify({ expectedCash: 85000 }),
        afterJson: JSON.stringify({ countedCash: 83500, difference: -1500 }),
        createdAt: new Date(now.getTime() - 20 * 60 * 60 * 1000),
      },
      {
        tenantId: pulperia.id,
        userId: supervisorPulperia.id,
        userName: supervisorPulperia.name,
        userRole: supervisorPulperia.role,
        action: "PRICE_CHANGE",
        entityType: "PRODUCT",
        entityId: arroz.id,
        summary: "Ajustó precio de Arroz Tío Pelón 1.8kg: ₡2650 → ₡2590",
        severity: "WARN",
        amountCrc: 60,
        beforeJson: JSON.stringify({ price: 2650, cost: arroz.cost }),
        afterJson: JSON.stringify({ price: 2590, cost: arroz.cost }),
        createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      },
    ],
  });

  await prisma.paymentGatewayConfig.create({
    data: {
      tenantId: pulperia.id,
      provider: "SINPE",
      isEnabled: true,
      environment: "PRODUCTION",
      publicKey: pulperia.sinpePhone,
      apiUser: pulperia.name,
      extraMeta: JSON.stringify({ bankName: "Banco Nacional" }),
      lastTestStatus: "VERIFIED",
      lastTestMessage: "Teléfono SINPE Móvil validado para mostrador.",
      lastTestAt: now,
    },
  });


  // =========================================================================
  // TENANT 2: BOUTIQUE PURA VIDA (TIENDA DE ROPA CON VARIANTES)
  // =========================================================================
  const boutique = await prisma.tenant.create({
    data: {
      name: "Boutique Pura Vida",
      legalName: "Moda Urbana Pura Vida Costa Rica S.A.",
      businessType: "ROPA",
      idType: "02",
      taxId: "3101789021",
      economicActivity: "477101",
      email: "ropa@yobpos.cr",
      phone: "2253-8900",
      sinpePhone: "8777-5678",
      province: "San José",
      canton: "Montes de Oca",
      district: "San Pedro",
      address: "100m este de la Iglesia de San Pedro, local 4",
      usdExchangeRate: 515,
      haciendaMode: "LOCAL_SIMULATION",
      branchCode: "001",
      terminalCode: "00001",
      brandColor: "#4f46e5",
      logoInitials: "PV",
      receiptFooter: "Cambios dentro de 15 días con etiqueta y tiquete. SINPE: 8777-5678",
      onboardingDismissed: true,
      nextTeSeq: 3,
      nextFeSeq: 1,
      nextNcSeq: 1,
    },
  });

  await prisma.subscription.create({
    data: {
      tenantId: boutique.id,
      planCode: "EMPRENDEDOR",
      status: "TRIAL",
      priceCrc: 12000,
      billingCycle: "MONTHLY",
      paymentProvider: "ONVOPAY",
      trialEndsAt: in14Days,
      currentPeriodEnd: in14Days,
      maxUsers: 2,
      maxProducts: 500,
    },
  });

  const boutiqueOwner = await prisma.user.create({
    data: {
      tenantId: boutique.id,
      name: "Valeria Rojas (Dueña)",
      username: "valeria.boutique",
      email: "ropa@yobpos.cr",
      passwordHash,
      role: "OWNER",
    },
  });

  const [catCamisetas, catPantalones, catVestidos, catCalzado, catAccesorios] =
    await Promise.all([
      prisma.category.create({ data: { tenantId: boutique.id, name: "Camisetas", color: "#2563eb" } }),
      prisma.category.create({ data: { tenantId: boutique.id, name: "Pantalones", color: "#0f766e" } }),
      prisma.category.create({ data: { tenantId: boutique.id, name: "Vestidos", color: "#db2777" } }),
      prisma.category.create({ data: { tenantId: boutique.id, name: "Calzado", color: "#ea580c" } }),
      prisma.category.create({ data: { tenantId: boutique.id, name: "Accesorios", color: "#7c3aed" } }),
    ]);

  const camiseta = await prisma.product.create({
    data: {
      tenantId: boutique.id,
      categoryId: catCamisetas.id,
      name: "Camiseta Algodón Premium",
      description: "100% algodón peinado corte regular",
      sku: "BPV-CAM-01",
      barcode: "7442001000010",
      cabysCode: "2822501000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: true,
      price: 12500,
      cost: 6800,
      stock: 28,
      minStock: 3,
      variants: {
        create: [
          { tenantId: boutique.id, size: "S", color: "Blanco", sku: "BPV-CAM-01-S-BLA", barcode: "7442001000101", stock: 6, minStock: 3 },
          { tenantId: boutique.id, size: "M", color: "Blanco", sku: "BPV-CAM-01-M-BLA", barcode: "7442001000102", stock: 8, minStock: 3 },
          { tenantId: boutique.id, size: "L", color: "Blanco", sku: "BPV-CAM-01-L-BLA", barcode: "7442001000103", stock: 2, minStock: 3 },
          { tenantId: boutique.id, size: "M", color: "Negro", sku: "BPV-CAM-01-M-NEG", barcode: "7442001000104", stock: 7, minStock: 3 },
          { tenantId: boutique.id, size: "L", color: "Negro", sku: "BPV-CAM-01-L-NEG", barcode: "7442001000105", stock: 5, minStock: 3 },
        ],
      },
    },
    include: { variants: true },
  });

  const jeans = await prisma.product.create({
    data: {
      tenantId: boutique.id,
      categoryId: catPantalones.id,
      name: "Jeans Slim Fit Clásico",
      description: "Mezclilla stretch resistente",
      sku: "BPV-JEA-01",
      barcode: "7442002000010",
      cabysCode: "2822101000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: true,
      price: 24900,
      cost: 14200,
      stock: 17,
      minStock: 3,
      variants: {
        create: [
          { tenantId: boutique.id, size: "30", color: "Azul Oscuro", sku: "BPV-JEA-30-AZU", barcode: "7442002000101", stock: 4, minStock: 3 },
          { tenantId: boutique.id, size: "32", color: "Azul Oscuro", sku: "BPV-JEA-32-AZU", barcode: "7442002000102", stock: 6, minStock: 3 },
          { tenantId: boutique.id, size: "34", color: "Azul Oscuro", sku: "BPV-JEA-34-AZU", barcode: "7442002000103", stock: 5, minStock: 3 },
          { tenantId: boutique.id, size: "32", color: "Negro", sku: "BPV-JEA-32-NEG", barcode: "7442002000104", stock: 2, minStock: 3 },
        ],
      },
    },
    include: { variants: true },
  });

  const vestido = await prisma.product.create({
    data: {
      tenantId: boutique.id,
      categoryId: catVestidos.id,
      name: "Vestido Verano Tropical",
      description: "Tela fresca lino-algodón",
      sku: "BPV-VES-01",
      barcode: "7442003000010",
      cabysCode: "2822401000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: true,
      price: 28500,
      cost: 15800,
      stock: 12,
      minStock: 2,
      variants: {
        create: [
          { tenantId: boutique.id, size: "S", color: "Coral", sku: "BPV-VES-S-COR", barcode: "7442003000101", stock: 4, minStock: 2 },
          { tenantId: boutique.id, size: "M", color: "Coral", sku: "BPV-VES-M-COR", barcode: "7442003000102", stock: 5, minStock: 2 },
          { tenantId: boutique.id, size: "L", color: "Verde Olivo", sku: "BPV-VES-L-OLI", barcode: "7442003000103", stock: 3, minStock: 2 },
        ],
      },
    },
    include: { variants: true },
  });

  await prisma.product.create({
    data: {
      tenantId: boutique.id,
      categoryId: catCalzado.id,
      name: "Tenis Urbanos Lona",
      description: "Suela vulcanizada antideslizante",
      sku: "BPV-TEN-01",
      barcode: "7442004000010",
      cabysCode: "2931001000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: true,
      price: 32000,
      cost: 18500,
      stock: 13,
      minStock: 2,
      variants: {
        create: [
          { tenantId: boutique.id, size: "38", color: "Blanco", sku: "BPV-TEN-38-BLA", barcode: "7442004000101", stock: 4, minStock: 2 },
          { tenantId: boutique.id, size: "40", color: "Blanco", sku: "BPV-TEN-40-BLA", barcode: "7442004000102", stock: 5, minStock: 2 },
          { tenantId: boutique.id, size: "42", color: "Negro", sku: "BPV-TEN-42-NEG", barcode: "7442004000103", stock: 4, minStock: 2 },
        ],
      },
    },
  });

  const gorra = await prisma.product.create({
    data: {
      tenantId: boutique.id,
      categoryId: catAccesorios.id,
      name: "Gorra Bordada Pura Vida",
      description: "Talla única ajustable",
      sku: "BPV-GOR-01",
      barcode: "7442005000010",
      cabysCode: "2824101000100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: false,
      price: 8500,
      cost: 4200,
      stock: 12,
      minStock: 3,
    },
  });

  const boutiqueSession = await prisma.cashRegisterSession.create({
    data: {
      tenantId: boutique.id,
      userId: boutiqueOwner.id,
      status: "OPEN",
      openingAmount: 35000,
      openedAt: new Date(now.getTime() - 3 * 60 * 60 * 1000),
    },
  });

  const camVar = camiseta.variants[1]; // M / Blanco
  const jeanVar = jeans.variants[1]; // 32 / Azul Oscuro
  const vesVar = vestido.variants[1]; // M / Coral

  await createSampleSale({
    tenant: boutique,
    sessionId: boutiqueSession.id,
    userId: boutiqueOwner.id,
    docType: "TE",
    seqNumber: 1,
    createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
    lines: [
      {
        productId: camiseta.id,
        variantId: camVar.id,
        productName: camiseta.name,
        variantLabel: `${camVar.size} / ${camVar.color}`,
        cabysCode: camiseta.cabysCode,
        unitOfMeasure: camiseta.unitOfMeasure,
        quantity: 2,
        unitPrice: camiseta.price,
        ivaRate: camiseta.ivaRate,
        ivaTariffCode: camiseta.ivaTariffCode,
      },
      {
        productId: gorra.id,
        productName: gorra.name,
        cabysCode: gorra.cabysCode,
        unitOfMeasure: gorra.unitOfMeasure,
        quantity: 1,
        unitPrice: gorra.price,
        ivaRate: gorra.ivaRate,
        ivaTariffCode: gorra.ivaTariffCode,
      },
    ],
    payments: [
      {
        methodCode: "06",
        methodLabel: "SINPE Móvil",
        amountCrc: 33500,
        receivedAmount: 33500,
        reference: "SINPE-772310",
      },
    ],
  });

  await createSampleSale({
    tenant: boutique,
    sessionId: boutiqueSession.id,
    userId: boutiqueOwner.id,
    docType: "TE",
    seqNumber: 2,
    createdAt: new Date(now.getTime() - 50 * 60 * 1000),
    lines: [
      {
        productId: jeans.id,
        variantId: jeanVar.id,
        productName: jeans.name,
        variantLabel: `${jeanVar.size} / ${jeanVar.color}`,
        cabysCode: jeans.cabysCode,
        unitOfMeasure: jeans.unitOfMeasure,
        quantity: 1,
        unitPrice: jeans.price,
        ivaRate: jeans.ivaRate,
        ivaTariffCode: jeans.ivaTariffCode,
      },
      {
        productId: vestido.id,
        variantId: vesVar.id,
        productName: vestido.name,
        variantLabel: `${vesVar.size} / ${vesVar.color}`,
        cabysCode: vestido.cabysCode,
        unitOfMeasure: vestido.unitOfMeasure,
        quantity: 1,
        unitPrice: vestido.price,
        ivaRate: vestido.ivaRate,
        ivaTariffCode: vestido.ivaTariffCode,
      },
    ],
    payments: [
      {
        methodCode: "02",
        methodLabel: "Tarjeta",
        amountCrc: 53400,
        receivedAmount: 53400,
        reference: "POS-882104",
      },
    ],
  });

  await prisma.haciendaConfig.create({
    data: {
      tenantId: boutique.id,
      environment: "LOCAL_SIMULATION",
      lastTestStatus: "VERIFIED",
      lastTestMessage: "Facturación interna activa lista para emitir comprobantes v4.4.",
      lastTestAt: now,
    },
  });


  await prisma.paymentGatewayConfig.create({
    data: {
      tenantId: boutique.id,
      provider: "SINPE",
      isEnabled: true,
      environment: "PRODUCTION",
      publicKey: boutique.sinpePhone,
      apiUser: boutique.name,
      extraMeta: JSON.stringify({ bankName: "BAC Credomatic" }),
      lastTestStatus: "VERIFIED",
      lastTestMessage: "Teléfono SINPE Móvil validado para mostrador.",
      lastTestAt: now,
    },
  });


  // =========================================================================
  // CLIENTES, FIADO, APARTADOS Y COMPRA XML DE PROVEEDOR (COSTA RICA)
  // =========================================================================
  const clientePulperia1 = await prisma.customer.create({
    data: {
      tenantId: pulperia.id,
      name: "Doña Marta Rodríguez",
      idType: "01",
      taxId: "106540321",
      phone: "8844-1122",
      creditLimit: 40000,
    },
  });
  await prisma.customer.create({
    data: {
      tenantId: pulperia.id,
      name: "Soda El Parque Zapote",
      idType: "02",
      taxId: "3102998877",
      phone: "2225-9900",
      email: "soda@ejemplo.cr",
      creditLimit: 120000,
    },
  });
  const fiadoEjemplo = await prisma.creditAccount.create({
    data: {
      tenantId: pulperia.id,
      customerId: clientePulperia1.id,
      userId: cajeroPulperia.id,
      type: "FIADO",
      status: "OPEN",
      description: "Diario de quincena (arroz, frijoles, leche)",
      totalAmount: 14500,
      paidAmount: 5000,
      balanceAmount: 9500,
      dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      itemsJson: "[]",
    },
  });
  await prisma.creditPayment.create({
    data: {
      tenantId: pulperia.id,
      accountId: fiadoEjemplo.id,
      userId: cajeroPulperia.id,
      amount: 5000,
      methodCode: "06",
      methodLabel: "SINPE Móvil",
      reference: "SINPE-40219",
      note: "Abono parcial quincena",
    },
  });

  await prisma.supplierPurchase.create({
    data: {
      tenantId: pulperia.id,
      userId: inventarioPulperia.id,
      supplierName: "Cooperativa de Productores de Leche Dos Pinos R.L.",
      supplierTaxId: "3004045032",
      invoiceNumber: "00100001010000000312",
      clave: "50621122600300404503200100001010000000312112233445",
      issueDate: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      currency: "CRC",
      subtotal: 20400,
      taxTotal: 204,
      total: 20604,
      acceptanceStatus: "ACCEPTED",
      xmlFilename: "dospinos-00312.xml",
      stockApplied: true,
      itemsJson: JSON.stringify([
        { description: "Leche Dos Pinos Semidescremada 1L", quantity: 24, unitPrice: 850, taxRate: 1, taxAmount: 204, lineTotal: 20604 },
      ]),
    },
  });

  const clienteBoutique = await prisma.customer.create({
    data: {
      tenantId: boutique.id,
      name: "Camila Brenes",
      idType: "01",
      taxId: "114560789",
      phone: "8711-3344",
      creditLimit: 60000,
    },
  });
  await prisma.creditAccount.create({
    data: {
      tenantId: boutique.id,
      customerId: clienteBoutique.id,
      userId: boutiqueOwner.id,
      type: "APARTADO",
      status: "OPEN",
      description: "Vestido Lino Floral M + Blusa blanca",
      totalAmount: 29500,
      paidAmount: 10000,
      balanceAmount: 19500,
      dueDate: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
      itemsJson: "[]",
    },
  });

  // =========================================================================
  // FOUNDER SUPER ADMIN (TORRE DE CONTROL YOB.POS)
  // =========================================================================
  const adminPasswordHash = await bcrypt.hash("admin1234", 10);
  await prisma.user.create({
    data: {
      tenantId: pulperia.id,
      name: "Administrador YOB.POS",
      username: "admin",
      email: "admin@yobpos.cr",
      passwordHash: adminPasswordHash,
      role: "SUPER_ADMIN",
    },
  });

  // Eventos iniciales de telemetría para analítica del fundador
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);
  const seedEvents = [
    { tenantId: null, eventType: "PAGE_VIEW", module: "landing", elementId: "page_load", path: "/", status: "SUCCESS", createdAt: hoursAgo(48) },
    { tenantId: null, eventType: "PAGE_VIEW", module: "landing", elementId: "page_load", path: "/", status: "SUCCESS", createdAt: hoursAgo(36) },
    { tenantId: null, eventType: "PAGE_VIEW", module: "landing", elementId: "page_load", path: "/", status: "SUCCESS", createdAt: hoursAgo(20) },
    { tenantId: null, eventType: "BUTTON_CLICK", module: "landing", elementId: "Comenzar 14 días gratis", path: "/", status: "SUCCESS", createdAt: hoursAgo(35) },
    { tenantId: null, eventType: "PAGE_VIEW", module: "registro", elementId: "page_load", path: "/registro", status: "SUCCESS", createdAt: hoursAgo(35) },
    { tenantId: null, eventType: "PAGE_VIEW", module: "registro", elementId: "page_load", path: "/registro", status: "SUCCESS", createdAt: hoursAgo(19) },
    { tenantId: pulperia.id, eventType: "FEATURE_USED", module: "registro", elementId: "tenant_registered", path: "/registro", status: "SUCCESS", createdAt: hoursAgo(34) },
    { tenantId: boutique.id, eventType: "FEATURE_USED", module: "registro", elementId: "tenant_registered", path: "/registro", status: "SUCCESS", createdAt: hoursAgo(18) },
    { tenantId: pulperia.id, eventType: "PAGE_VIEW", module: "pos", elementId: "page_load", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(10) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Cobrar Venta (F9)", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(9) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Cobrar Venta (F9)", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(6) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Emitir Comprobante v4.4", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(9) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Emitir Comprobante v4.4", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(6) },
    { tenantId: pulperia.id, eventType: "FEATURE_USED", module: "pos", elementId: "sale_completed", path: "/api/sales", status: "SUCCESS", createdAt: hoursAgo(9) },
    { tenantId: pulperia.id, eventType: "FEATURE_USED", module: "pos", elementId: "sale_completed", path: "/api/sales", status: "SUCCESS", createdAt: hoursAgo(6) },
    { tenantId: boutique.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Vista Cliente", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(5) },
    { tenantId: boutique.id, eventType: "BUTTON_CLICK", module: "pos", elementId: "Enviar por WhatsApp", path: "/app/pos", status: "SUCCESS", createdAt: hoursAgo(5) },
    { tenantId: boutique.id, eventType: "FEATURE_USED", module: "pos", elementId: "sale_completed", path: "/api/sales", status: "SUCCESS", createdAt: hoursAgo(5) },
    { tenantId: pulperia.id, eventType: "PAGE_VIEW", module: "productos", elementId: "page_load", path: "/app/productos", status: "SUCCESS", createdAt: hoursAgo(8) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "productos", elementId: "Agregar Producto", path: "/app/productos", status: "SUCCESS", createdAt: hoursAgo(8) },
    { tenantId: boutique.id, eventType: "PAGE_VIEW", module: "ventas", elementId: "page_load", path: "/app/ventas", status: "SUCCESS", createdAt: hoursAgo(4) },
    { tenantId: boutique.id, eventType: "BUTTON_CLICK", module: "ventas", elementId: "Ticket / XML", path: "/app/ventas", status: "SUCCESS", createdAt: hoursAgo(4) },
    { tenantId: pulperia.id, eventType: "PAGE_VIEW", module: "integraciones", elementId: "page_load", path: "/app/integraciones", status: "SUCCESS", createdAt: hoursAgo(3) },
    { tenantId: pulperia.id, eventType: "BUTTON_CLICK", module: "integraciones", elementId: "Probar Conexión", path: "/app/integraciones", status: "SUCCESS", createdAt: hoursAgo(3) },
    { tenantId: pulperia.id, eventType: "API_ERROR", module: "integraciones", elementId: "Probar Conexión", path: "/api/integrations/hacienda/test", status: "ERROR", statusCode: 400, durationMs: 185, errorMessage: "Faltan credenciales ATV o llave .p12 para conectar con Hacienda.", createdAt: hoursAgo(2) },
    { tenantId: boutique.id, eventType: "DEAD_CLICK", module: "pos", elementId: "Abrir Caja", path: "/app/pos", status: "NO_EFFECT", errorMessage: "Clics repetidos sin respuesta aparente", createdAt: hoursAgo(1) },
  ];

  await prisma.productEvent.createMany({
    data: seedEvents.map((e) => ({
      ...e,
      sessionKey: "seed-session",
      metadata: "{}",
    })),
  });

  console.log("Seed YOB.POS completado:");
  console.log("  - Super Admin YOB.POS:     admin / admin@yobpos.cr (clave: admin1234) [SUPER_ADMIN]");
  console.log("  - Pulpería Dueño:          carlos.dueno / pulperia@yobpos.cr (clave: demo1234 · PIN: 1111) [OWNER]");
  console.log("  - Pulpería Supervisor:     andrea.sup / supervisor.pulperia@yobpos.cr (clave: demo1234 · PIN: 2222) [MANAGER]");
  console.log("  - Pulpería Inventario:     luis.bodega / inventario.pulperia@yobpos.cr (clave: demo1234 · PIN: 3333) [INVENTORY]");
  console.log("  - Pulpería Cajero:         sofia.caja / cajero.pulperia@yobpos.cr (clave: demo1234 · PIN: 4444) [CASHIER]");
  console.log("  - Pulpería Contador:       marcela.conta / contador.pulperia@yobpos.cr (clave: demo1234) [ACCOUNTANT · GRATIS]");
  console.log("  - Boutique Pura Vida:      valeria.boutique / ropa@yobpos.cr (clave: demo1234) [OWNER]");
}

main()
  .catch((err) => {
    console.error("Error en seed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
