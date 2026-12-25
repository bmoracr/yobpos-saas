import { prisma } from "./prisma";
import { round2 } from "./format";

export async function getCashSessionSummary(sessionId: string, tenantId: string) {
  const session = await prisma.cashRegisterSession.findFirst({
    where: { id: sessionId, tenantId },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      openedBy: { select: { id: true, name: true, email: true, role: true } },
      closedBy: { select: { id: true, name: true, email: true, role: true } },
      movements: {
        include: {
          user: { select: { name: true } },
          creditPayment: {
            select: {
              id: true,
              paymentKind: true,
              methodCode: true,
              methodLabel: true,
              reference: true,
              account: {
                select: {
                  id: true,
                  type: true,
                  customer: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      sales: {
        include: {
          payments: true,
        },
      },
      creditPayments: {
        include: {
          user: { select: { name: true } },
          account: {
            select: {
              id: true,
              type: true,
              description: true,
              customer: { select: { id: true, name: true, phone: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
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

  let creditPaymentsTotal = 0;
  let creditPaymentsCash = 0;
  let creditPaymentsNonCash = 0;
  let creditPaymentsCount = 0;

  let creditSettlementsTotal = 0;
  let creditSettlementsCash = 0;
  let creditSettlementsNonCash = 0;
  let creditSettlementsCount = 0;

  let creditSinpeTotal = 0;
  let creditCardTotal = 0;
  let creditTransferTotal = 0;
  let creditOtherTotal = 0;

  for (const cp of session.creditPayments) {
    const isSettlement = cp.paymentKind === "SETTLEMENT";
    const isCash = cp.methodCode === "01";

    if (isSettlement) {
      creditSettlementsTotal = round2(creditSettlementsTotal + cp.amount);
      creditSettlementsCount += 1;
      if (isCash) creditSettlementsCash = round2(creditSettlementsCash + cp.amount);
      else creditSettlementsNonCash = round2(creditSettlementsNonCash + cp.amount);
    } else {
      creditPaymentsTotal = round2(creditPaymentsTotal + cp.amount);
      creditPaymentsCount += 1;
      if (isCash) creditPaymentsCash = round2(creditPaymentsCash + cp.amount);
      else creditPaymentsNonCash = round2(creditPaymentsNonCash + cp.amount);
    }

    if (cp.methodCode === "06") creditSinpeTotal = round2(creditSinpeTotal + cp.amount);
    else if (cp.methodCode === "02") creditCardTotal = round2(creditCardTotal + cp.amount);
    else if (cp.methodCode === "04") creditTransferTotal = round2(creditTransferTotal + cp.amount);
    else if (!isCash) creditOtherTotal = round2(creditOtherTotal + cp.amount);
  }

  const creditTotal = round2(creditPaymentsTotal + creditSettlementsTotal);
  const creditCashTotal = round2(creditPaymentsCash + creditSettlementsCash);

  // Exclude CashMovements linked to a CreditPayment so credit inflows are NEVER double-counted.
  let manualCashIn = 0;
  let manualCashOut = 0;
  for (const mov of session.movements) {
    if (mov.creditPaymentId || mov.category !== "MANUAL") continue;
    if (mov.methodCode !== "01") continue;
    if (mov.type === "IN") manualCashIn = round2(manualCashIn + mov.amount);
    else if (mov.type === "OUT") manualCashOut = round2(manualCashOut + mov.amount);
  }

  const cashIn = round2(manualCashIn + creditCashTotal);
  const cashOut = manualCashOut;
  const totalInflowsAllMethods = round2(totalGrossSales + creditTotal + manualCashIn);
  const expectedCash = round2(
    session.openingAmount + cashSales + creditCashTotal + manualCashIn - manualCashOut
  );

  return {
    id: session.id,
    status: session.status,
    registerLabel: session.registerLabel,
    branchCode: session.branchCode,
    openingAmount: session.openingAmount,
    openedAt: session.openedAt,
    closedAt: session.closedAt,
    countedCash: session.countedCash,
    difference: session.difference,
    notes: session.notes,
    user: session.user,
    responsibleUser: session.user,
    openedBy: session.openedBy ?? session.user,
    closedBy: session.closedBy,
    movements: session.movements,
    creditPayments: session.creditPayments,
    metrics: {
      cashSales,
      sinpeSales,
      cardSales,
      transferSales,
      otherSales,
      creditPaymentsTotal,
      creditPaymentsCash,
      creditPaymentsNonCash,
      creditPaymentsCount,
      creditSettlementsTotal,
      creditSettlementsCash,
      creditSettlementsNonCash,
      creditSettlementsCount,
      creditTotal,
      creditCashTotal,
      creditSinpeTotal,
      creditCardTotal,
      creditTransferTotal,
      creditOtherTotal,
      manualCashIn,
      manualCashOut,
      cashIn,
      cashOut,
      totalInflowsAllMethods,
      expectedCash,
      completedSalesCount,
      refundedSalesCount,
      totalGrossSales,
    },
  };
}
