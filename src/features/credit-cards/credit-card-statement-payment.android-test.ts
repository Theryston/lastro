import type {
  CreditCardPurchase,
  CreditCardPurchaseRecord,
} from "./credit-card-purchase";
import {
  getCreditCardStatement,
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

const purchase: CreditCardPurchase = {
  id: "groceries",
  cardId: card.id,
  description: "Groceries",
  category: "groceries",
  purchaseDate: "2028-02-09",
  amountInCents: 10_000,
};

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
    current.status !== "Open" ||
    current.paymentStatus !== "Paid" ||
    current.totalInCents !== 10_000n
  ) {
    throw new Error(
      "The current statement must stay Open through closing even after it is paid.",
    );
  }

  const correction: CreditCardPurchase = {
    ...purchase,
    id: "forgotten-purchase",
    description: "Forgotten purchase",
    purchaseDate: "2028-02-10",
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
}
