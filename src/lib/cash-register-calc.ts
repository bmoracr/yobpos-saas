import { prisma } from "./prisma";
import { round2 } from "./format";

export async function getCashSessionSummary(sessionId: string, tenantId: string) {
  const session = await prisma.cashRegisterSession.findFirst({
    where: { id: sessionId, tenantId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      movements: {
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      sales: {
        include: {
          payments: true,
        },
      },
    },
  });

  if (!session) return null;

  let cashSales = 0;
  let sinpeSales = 0;
  let cardSales = 0;
  let transferSales = 0;
  let otherSales = 0;
  let completedSalesCount = 0;
  let refundedSalesCount = 0;
  let totalGrossSales = 0;

  for (const sale of session.sales) {
    if (sale.status === "REFUNDED") {
      refundedSalesCount += 1;
      continue;
    }
    completedSalesCount += 1;
    totalGrossSales = round2(totalGrossSales + sale.total);

    for (const payment of sale.payments) {
      if (payment.methodCode === "01") cashSales = round2(cashSales + payment.amountCrc);
      else if (payment.methodCode === "06") sinpeSales = round2(sinpeSales + payment.amountCrc);
      else if (payment.methodCode === "02") cardSales = round2(cardSales + payment.amountCrc);
      else if (payment.methodCode === "04") transferSales = round2(transferSales + payment.amountCrc);
      else otherSales = round2(otherSales + payment.amountCrc);
    }
  }

  let cashIn = 0;
  let cashOut = 0;
  for (const mov of session.movements) {
    if (mov.type === "IN") cashIn = round2(cashIn + mov.amount);
    else if (mov.type === "OUT") cashOut = round2(cashOut + mov.amount);
  }

  const expectedCash = round2(
    session.openingAmount + cashSales + cashIn - cashOut
  );

  return {
    id: session.id,
    status: session.status,
    openingAmount: session.openingAmount,
    openedAt: session.openedAt,
    closedAt: session.closedAt,
    countedCash: session.countedCash,
    difference: session.difference,
    notes: session.notes,
    user: session.user,
    movements: session.movements,
    metrics: {
      cashSales,
      sinpeSales,
      cardSales,
      transferSales,
      otherSales,
      cashIn,
      cashOut,
      expectedCash,
      completedSalesCount,
      refundedSalesCount,
      totalGrossSales,
    },
  };
}
