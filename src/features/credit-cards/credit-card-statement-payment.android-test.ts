import type { CreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence";
import { getRemainingBalanceAfterPayment } from "./credit-card-statement-payment";
import {
  getCreditCardRecurrencePurchaseId,
  type CreditCardPurchase,
  type CreditCardPurchaseRecord,
} from "./credit-card-purchase";
import {
  getCreditCardStatement,
  getEstimatedRemainingBalanceInCents,
  type CreditCardStatementPayment,
} from "./credit-card-statement";

const card = {
  id: "everyday-card",
  name: "Everyday",
  limitInCents: 50_000,
  closingDay: 10,
  dueDay: 15,
  registrationOrder: 1,
};

const purchase = {
  id: "groceries",
  cardId: card.id,
  description: "Groceries",
  category: "groceries",
  purchaseDate: "2028-02-09",
  amountInCents: 10_000,
} as const satisfies CreditCardPurchase;

const records: readonly CreditCardPurchaseRecord[] = [
  purchase,
  {
    ...purchase,
    id: "music-subscription",
    description: "Music subscription",
    recurrenceCharge: {
      recurrenceId: "music",
      scheduledDate: purchase.purchaseDate,
    },
    recurrenceOutcome: "skipped",
  },
];

const payment: CreditCardStatementPayment = {
  id: "partial-payment",
  accountId: "bank-account",
  direction: "debit",
  description: "Statement payment",
  statementPayment: { cardId: card.id, statementMonth: "2028-02" },
  movementDate: "2028-02-10",
  registrationOrder: 1,
  amountInCents: 4_000,
};

const unrelatedPayments = [
  {
    ...payment,
    id: "other-card-payment",
    statementPayment: { cardId: "travel-card", statementMonth: "2028-02" },
  },
  {
    ...payment,
    id: "future-payment",
    movementDate: "2028-03-01",
    statementPayment: { cardId: card.id, statementMonth: "2028-03" },
  },
];

function getFebruaryStatement(
  today: string,
  payments: readonly CreditCardStatementPayment[],
  purchases = records,
) {
  return getCreditCardStatement(
    card,
    today,
    purchases,
    "2028-02",
    [],
    payments,
  );
}

export function testCreditCardStatementBalance() {
  for (const { payments, paid, remaining } of [
    { payments: unrelatedPayments, paid: 0n, remaining: 10_000n },
    {
      payments: [...unrelatedPayments, payment],
      paid: 4_000n,
      remaining: 6_000n,
    },
  ]) {
    const due = getFebruaryStatement("2028-02-15", payments);
    if (
      due.status !== "Closed" ||
      due.dueDate !== "2028-02-15" ||
      due.totalInCents !== 10_000n ||
      due.paidInCents !== paid ||
      due.remainingBalanceInCents !== remaining
    ) {
      throw new Error(
        "A statement must count only its own payments and stay Closed on the due date while a balance remains.",
      );
    }

    const late = getFebruaryStatement("2028-02-16", payments);
    if (
      late.status !== "Overdue" ||
      late.totalInCents !== 10_000n ||
      late.paidInCents !== paid ||
      late.remainingBalanceInCents !== remaining
    ) {
      throw new Error(
        "An outstanding statement must become Overdue the day after its due date, with the same purchase total and balance.",
      );
    }
  }

  const fullPayments = [
    payment,
    {
      ...payment,
      id: "final-payment",
      registrationOrder: 2,
      amountInCents: 6_000,
    },
  ];
  for (const today of ["2028-02-15", "2028-02-16"]) {
    const settled = getFebruaryStatement(today, fullPayments);
    if (
      settled.status !== "Closed" ||
      settled.paymentStatus !== "Paid" ||
      settled.totalInCents !== 10_000n ||
      settled.paidInCents !== 10_000n ||
      settled.remainingBalanceInCents !== 0n
    ) {
      throw new Error(
        "A statement whose purchases are fully covered by recorded payments must be Paid even after its due date.",
      );
    }
  }

  const current = getFebruaryStatement("2028-02-10", fullPayments);
  if (
    current.status !== "Closed" ||
    current.paymentStatus !== "Paid" ||
    current.totalInCents !== 10_000n
  ) {
    throw new Error(
      "The previous statement must be Closed on the closing date and retain its payments.",
    );
  }

  const correction: CreditCardPurchase = {
    ...purchase,
    id: "forgotten-purchase",
    description: "Forgotten purchase",
    purchaseDate: "2028-02-09",
    amountInCents: 2_000,
  };
  const revisedRecords = [...records, correction];
  for (const { today, expectedStatus } of [
    { today: "2028-02-15", expectedStatus: "Closed" },
    { today: "2028-02-16", expectedStatus: "Overdue" },
  ]) {
    const revised = getFebruaryStatement(today, fullPayments, revisedRecords);
    if (
      revised.status === "Open" ||
      revised.status !== expectedStatus ||
      revised.month !== "2028-02" ||
      revised.purchases.length !== 2 ||
      revised.purchases.filter(({ id }) => id === correction.id).length !== 1 ||
      revised.totalInCents !== 12_000n ||
      revised.paidInCents !== 10_000n ||
      revised.remainingBalanceInCents !== 2_000n
    ) {
      throw new Error(
        "A backdated purchase must revise its original statement once and preserve payments made toward it.",
      );
    }
  }

  const nextCycle = getCreditCardStatement(card, "2028-02-16", revisedRecords);
  if (
    nextCycle.month !== "2028-03" ||
    nextCycle.purchases.length !== 0 ||
    nextCycle.totalInCents !== 0n
  ) {
    throw new Error("A backdated purchase must stay in its original cycle.");
  }

  const earlyPayment = {
    ...payment,
    movementDate: "2028-02-08",
    amountInCents: 5_000,
  };
  const recurrence: CreditCardRecurrence = {
    id: "weekly-lessons",
    cardId: card.id,
    description: "Weekly lessons",
    category: "other",
    firstScheduledDate: earlyPayment.movementDate,
    frequency: "weekly",
    amountInCents: 2_000,
  };
  const purchasesAroundPayment: readonly CreditCardPurchaseRecord[] = [
    ...records,
    {
      ...purchase,
      id: "earlier-statement-purchase",
      purchaseDate: "2028-01-09",
      amountInCents: 5_000,
    },
  ];
  const withExpectedCharge = getCreditCardStatement(
    card,
    "2028-02-09",
    purchasesAroundPayment,
    "2028-02",
    [recurrence],
    [earlyPayment],
  );
  if (
    withExpectedCharge.status !== "Open" ||
    withExpectedCharge.forecast.totalInCents !== 2_000n ||
    withExpectedCharge.paidInCents !== 0n ||
    withExpectedCharge.remainingBalanceInCents !== 10_000n ||
    getEstimatedRemainingBalanceInCents(withExpectedCharge) !== 12_000n
  ) {
    throw new Error(
      "An expected charge must count toward the estimated balance until it posts.",
    );
  }

  const estimatedBalanceAfterPayment = getRemainingBalanceAfterPayment(
    card,
    "2028-02-09",
    purchasesAroundPayment,
    [earlyPayment],
    {
      id: "payment-preview",
      accountId: payment.accountId,
      cardId: card.id,
      statementMonth: "2028-02",
      movementDate: "2028-02-09",
      amountInCents: 4_000,
    },
    [recurrence],
  );
  if (estimatedBalanceAfterPayment !== 8_000n) {
    throw new Error(
      "The remaining balance after a partial payment must include expected charges.",
    );
  }

  const recurrenceCharge = {
    recurrenceId: recurrence.id,
    scheduledDate: recurrence.firstScheduledDate,
  };
  const postedCharge: CreditCardPurchase = {
    ...purchase,
    id: getCreditCardRecurrencePurchaseId(recurrenceCharge),
    description: recurrence.description,
    purchaseDate: recurrence.firstScheduledDate,
    recurrenceCharge,
    amountInCents: recurrence.amountInCents,
  };
  const afterPayment = getCreditCardStatement(
    card,
    "2028-02-09",
    [...purchasesAroundPayment, postedCharge],
    "2028-02",
    [recurrence],
    [earlyPayment],
  );
  if (
    afterPayment.status !== "Open" ||
    afterPayment.forecast.totalInCents !== 0n ||
    afterPayment.paidInCents !== 2_000n ||
    afterPayment.remainingBalanceInCents !== 10_000n
  ) {
    throw new Error(
      "A payment must cover its target's same-day purchases before older debts and leave later target purchases outstanding when those debts use the remaining payment.",
    );
  }
}

export function testCreditCardStatementExcessAllocation() {
  const olderPurchases = [
    {
      ...purchase,
      id: "january",
      purchaseDate: "2028-01-05",
      amountInCents: 4_000,
    },
    {
      ...purchase,
      id: "december",
      purchaseDate: "2027-12-08",
      amountInCents: 3_000,
    },
  ];
  const otherCard = { ...card, id: "travel-card" };
  const purchases = [
    purchase,
    ...olderPurchases,
    { ...olderPurchases[0], cardId: otherCard.id, id: "travel" },
  ];
  const today = "2028-02-10";
  const payments = [{ ...payment, amountInCents: 15_000 }];
  const read = (month: string, selectedCard = card) =>
    getCreditCardStatement(selectedCard, today, purchases, month, [], payments);
  if (
    read("2028-02").paidInCents !== 10_000n ||
    read("2027-12").paidInCents !== 3_000n ||
    read("2028-01").remainingBalanceInCents !== 2_000n ||
    read("2028-01", otherCard).remainingBalanceInCents !== 4_000n
  ) {
    throw new Error(
      "An excess payment must cover its target first and then the oldest outstanding statements on the same card.",
    );
  }

  const backdatedReview = getRemainingBalanceAfterPayment(
    card,
    today,
    purchases,
    [],
    {
      id: payment.id,
      cardId: card.id,
      statementMonth: "2028-02",
      accountId: payment.accountId,
      movementDate: "2028-02-08",
      amountInCents: 8_000,
    },
  );
  if (backdatedReview !== 9_000n) {
    throw new Error(
      "The payment review must use the actual date, so older debt is covered before credit reaches a later target purchase.",
    );
  }
}

export function testCreditCardStatementHeldCredit() {
  const firstPayment = {
    ...payment,
    movementDate: "2028-02-08",
    amountInCents: 3_000,
  };
  const secondPayment = {
    ...firstPayment,
    id: "second-advance",
    registrationOrder: 2,
    amountInCents: 2_000,
  };
  const payments = [secondPayment, firstPayment];
  const purchases = [{ ...purchase, amountInCents: 4_000 }];
  const empty = getFebruaryStatement("2028-02-08", payments, purchases);
  const covered = getFebruaryStatement("2028-02-09", payments, purchases);
  const firstAllocation = covered.paymentAllocations?.get(firstPayment.id);
  const secondAllocation = covered.paymentAllocations?.get(secondPayment.id);

  if (
    empty.status !== "Open" ||
    empty.paymentStatus !== undefined ||
    empty.unusedCreditInCents !== 5_000n ||
    covered.status !== "Open" ||
    covered.paymentStatus !== "Paid" ||
    covered.paidInCents !== 4_000n ||
    covered.remainingBalanceInCents !== 0n ||
    covered.unusedCreditInCents !== 1_000n ||
    firstAllocation?.appliedByMonth.get("2028-02") !== 3_000n ||
    firstAllocation.unusedCreditInCents !== 0n ||
    secondAllocation?.appliedByMonth.get("2028-02") !== 1_000n ||
    secondAllocation.unusedCreditInCents !== 1_000n
  ) {
    throw new Error(
      "An empty statement can hold credit, and later purchases must consume that credit in payment order.",
    );
  }

  const laterPurchases = [{ ...purchases[0], purchaseDate: "2028-02-11" }];
  const originalStatement = getFebruaryStatement(
    "2028-02-11",
    payments,
    laterPurchases,
  );
  if (
    originalStatement.month !== "2028-02" ||
    originalStatement.status !== "Closed" ||
    originalStatement.paymentStatus !== undefined ||
    originalStatement.nextMonth !== "2028-03" ||
    originalStatement.paymentAllocations
      .get(firstPayment.id)
      ?.appliedByMonth.get("2028-03") !== 3_000n
  ) {
    throw new Error(
      "An advance's original statement must remain available after closing, even when its credit covers a purchase in a later cycle.",
    );
  }
}
