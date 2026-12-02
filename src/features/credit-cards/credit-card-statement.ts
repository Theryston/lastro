import { isLocalDateKey } from "../../shared/finance/local-date";
import {
  getCreditCardRecurrenceCharges,
  type CreditCardRecurrence,
  type CreditCardRecurrenceCharge,
} from "../credit-card-recurrences/credit-card-recurrence";
import type { StatementPaymentDebit } from "../bank-transactions/bank-transaction";
import { compareBankTransactionsByRecency } from "../bank-transactions/bank-transaction-order";
import type { CreditCard } from "./credit-card";
import {
  getPostedCreditCardPurchases,
  type CreditCardPurchase,
  type CreditCardPurchaseRecord,
} from "./credit-card-purchase";

function effectiveDate(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date;
}

function getClosingDate(card: CreditCard, date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const closingDate = effectiveDate(year, month - 1, card.closingDay);
  return day < closingDate.getUTCDate()
    ? closingDate
    : effectiveDate(year, month, card.closingDay);
}

function getDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function getCreditCardStatementForDate(card: CreditCard, date: string) {
  return getStatementDates(card, getClosingDate(card, date));
}

function getStatementDates(card: CreditCard, closingDate: Date) {
  const closingYear = closingDate.getUTCFullYear();
  const closingMonth = closingDate.getUTCMonth();
  let dueDate = effectiveDate(closingYear, closingMonth, card.dueDay);

  if (dueDate <= closingDate) {
    dueDate = effectiveDate(closingYear, closingMonth + 1, card.dueDay);
  }

  const firstDate = effectiveDate(
    closingYear,
    closingMonth - 1,
    card.closingDay,
  );
  const closingDateKey = getDateKey(closingDate);
  return {
    firstDate:
      closingYear === 1 && closingMonth === 0
        ? "0001-01-01"
        : getDateKey(firstDate),
    closingDate: closingDateKey,
    dueDate: getDateKey(dueDate),
    month: closingDateKey.slice(0, 7),
  };
}

type CreditCardStatementForecast = {
  charges: readonly (CreditCardRecurrenceCharge & { status: "expected" })[];
  totalInCents: bigint;
  estimatedClosingTotalInCents: bigint;
};

export type CreditCardStatementPayment = StatementPaymentDebit;

type PaymentAllocation = {
  appliedByMonth: Map<string, bigint>;
  unusedCreditInCents: bigint;
};

function allocateStatementPayments(
  purchasesByMonth: ReadonlyMap<string, readonly CreditCardPurchase[]>,
  payments: readonly CreditCardStatementPayment[],
) {
  const events = [
    ...Array.from(purchasesByMonth, ([month, purchases]) =>
      purchases.map(({ purchaseDate, amountInCents }) => ({
        month,
        date: purchaseDate,
        amountInCents,
        kind: "purchase" as const,
      })),
    ).flat(),
    ...payments.map((payment) => ({
      id: payment.id,
      month: payment.statementPayment.statementMonth,
      date: payment.movementDate,
      amountInCents: payment.amountInCents,
      order: payment.registrationOrder,
      kind: "payment" as const,
    })),
  ];
  events.sort((first, second) => {
    if (first.date !== second.date) return first.date < second.date ? -1 : 1;
    if (first.kind !== second.kind) return first.kind === "purchase" ? -1 : 1;
    return first.kind === "payment" && second.kind === "payment"
      ? first.order - second.order
      : 0;
  });

  const remainingByMonth = new Map<string, bigint>();
  const paidByMonth = new Map<string, bigint>();
  const paymentAllocations = new Map<string, PaymentAllocation>();
  const heldCredit: PaymentAllocation[] = [];
  let firstUnusedCredit = 0;
  const months = [...purchasesByMonth.keys()].sort();

  function cover(month: string, allocation: PaymentAllocation) {
    const remaining = remainingByMonth.get(month) ?? 0n;
    const available = allocation.unusedCreditInCents;
    const covered = available > remaining ? remaining : available;
    if (covered === 0n) return;
    remainingByMonth.set(month, remaining - covered);
    paidByMonth.set(month, (paidByMonth.get(month) ?? 0n) + covered);
    allocation.appliedByMonth.set(
      month,
      (allocation.appliedByMonth.get(month) ?? 0n) + covered,
    );
    allocation.unusedCreditInCents -= covered;
  }

  for (const event of events) {
    const { month } = event;
    const amountInCents = BigInt(event.amountInCents);
    if (event.kind === "purchase") {
      remainingByMonth.set(
        month,
        (remainingByMonth.get(month) ?? 0n) + amountInCents,
      );
      while (
        firstUnusedCredit < heldCredit.length &&
        (remainingByMonth.get(month) ?? 0n) > 0n
      ) {
        const credit = heldCredit[firstUnusedCredit];
        cover(month, credit);
        if (credit.unusedCreditInCents === 0n) firstUnusedCredit++;
      }
      continue;
    }

    const allocation = {
      appliedByMonth: new Map<string, bigint>(),
      unusedCreditInCents: amountInCents,
    };
    cover(month, allocation);
    for (const otherMonth of months) {
      if (allocation.unusedCreditInCents === 0n) break;
      if (otherMonth !== month) cover(otherMonth, allocation);
    }
    paymentAllocations.set(event.id, allocation);
    if (allocation.unusedCreditInCents > 0n) heldCredit.push(allocation);
  }

  return {
    paidByMonth,
    paymentAllocations,
    unusedCreditInCents: heldCredit.reduce(
      (total, credit) => total + credit.unusedCreditInCents,
      0n,
    ),
  };
}

export type CreditCardStatement = ReturnType<
  typeof getCreditCardStatementForDate
> & {
  previousMonth: string | undefined;
  nextMonth: string | undefined;
  purchases: readonly CreditCardPurchase[];
  totalInCents: bigint;
  paidInCents: bigint;
  remainingBalanceInCents: bigint;
  unusedCreditInCents: bigint;
  paymentHistory: readonly CreditCardStatementPayment[];
  paymentAllocations: ReadonlyMap<
    string,
    Readonly<{
      appliedByMonth: ReadonlyMap<string, bigint>;
      unusedCreditInCents: bigint;
    }>
  >;
  paymentStatus: "Partially paid" | "Paid" | undefined;
} & (
    | { status: "Open"; forecast: CreditCardStatementForecast }
    | { status: "Closed" | "Overdue" }
  );

export function getEstimatedRemainingBalanceInCents(
  statement: CreditCardStatement,
) {
  return statement.status === "Open"
    ? statement.forecast.estimatedClosingTotalInCents - statement.paidInCents
    : statement.remainingBalanceInCents;
}

export function getCreditCardStatement(
  card: CreditCard,
  today: string,
  records: readonly CreditCardPurchaseRecord[],
  requestedMonth?: string,
  recurrences: readonly CreditCardRecurrence[] = [],
  payments: readonly CreditCardStatementPayment[] = [],
  additionalMonths: readonly string[] = [],
): CreditCardStatement {
  const openClosingDate = getClosingDate(card, today);
  const openDates = getStatementDates(card, openClosingDate);
  const purchasesByMonth = new Map<string, CreditCardPurchase[]>([
    [openDates.month, []],
  ]);

  for (const purchase of getPostedCreditCardPurchases(records)) {
    if (purchase.cardId !== card.id || purchase.purchaseDate > today) continue;
    const closingDate = getClosingDate(card, purchase.purchaseDate);
    const month = getDateKey(closingDate).slice(0, 7);
    if (month > openDates.month) continue;

    const statementPurchases = purchasesByMonth.get(month);
    if (statementPurchases) statementPurchases.push(purchase);
    else purchasesByMonth.set(month, [purchase]);
  }

  const effectivePayments = payments.filter(
    ({ statementPayment, movementDate }) =>
      statementPayment.cardId === card.id && movementDate <= today,
  );
  for (const {
    statementPayment: { statementMonth },
  } of effectivePayments) {
    if (!purchasesByMonth.has(statementMonth)) {
      purchasesByMonth.set(statementMonth, []);
    }
  }

  for (const month of additionalMonths) {
    if (
      month < openDates.month &&
      isLocalDateKey(`${month}-01`) &&
      !purchasesByMonth.has(month)
    ) {
      purchasesByMonth.set(month, []);
    }
  }

  const month =
    requestedMonth && purchasesByMonth.has(requestedMonth)
      ? requestedMonth
      : openDates.month;
  const months = [...purchasesByMonth.keys()].sort();
  const monthIndex = months.indexOf(month);
  const statementPurchases = purchasesByMonth.get(month) ?? [];
  const totalInCents = statementPurchases.reduce(
    (total, purchase) => total + BigInt(purchase.amountInCents),
    0n,
  );
  const { paidByMonth, paymentAllocations, unusedCreditInCents } =
    allocateStatementPayments(purchasesByMonth, effectivePayments);
  const paymentHistory = effectivePayments
    .filter(
      ({ id, statementPayment }) =>
        statementPayment.statementMonth === month ||
        paymentAllocations.get(id)?.appliedByMonth.has(month),
    )
    .sort(compareBankTransactionsByRecency);
  const paidInCents = paidByMonth.get(month) ?? 0n;
  const remainingBalanceInCents = totalInCents - paidInCents;
  const paymentStatus =
    paidInCents === 0n
      ? undefined
      : remainingBalanceInCents === 0n
        ? "Paid"
        : "Partially paid";
  const totals = {
    previousMonth: months[monthIndex - 1],
    nextMonth: months[monthIndex + 1],
    purchases: statementPurchases.sort((first, second) =>
      second.purchaseDate.localeCompare(first.purchaseDate),
    ),
    totalInCents,
    paidInCents,
    remainingBalanceInCents,
    paymentHistory,
    paymentAllocations,
    unusedCreditInCents,
    paymentStatus,
  } as const;
  if (month !== openDates.month) {
    const [year, closingMonth] = month.split("-").map(Number);
    const dates = getStatementDates(
      card,
      effectiveDate(year, closingMonth - 1, card.closingDay),
    );
    return {
      ...dates,
      ...totals,
      status:
        remainingBalanceInCents > 0n && today > dates.dueDate
          ? "Overdue"
          : "Closed",
    };
  }

  const lastPurchaseDate = new Date(openClosingDate);
  lastPurchaseDate.setUTCDate(lastPurchaseDate.getUTCDate() - 1);
  const charges = getCreditCardRecurrenceCharges(
    recurrences.filter(({ cardId }) => cardId === card.id),
    {
      from: openDates.firstDate,
      through: getDateKey(lastPurchaseDate),
      records,
    },
  ).filter((charge) => charge.status === "expected");
  const expectedTotal = charges.reduce(
    (total, charge) => total + BigInt(charge.amountInCents),
    0n,
  );

  return {
    ...openDates,
    ...totals,
    status: "Open",
    forecast: {
      charges,
      totalInCents: expectedTotal,
      estimatedClosingTotalInCents: totals.totalInCents + expectedTotal,
    },
  };
}

export function getCreditCardRecurrenceStatementShortcut(
  card: CreditCard,
  today: string,
  records: readonly CreditCardPurchaseRecord[],
  scheduledDate: string,
) {
  const dates = getCreditCardStatementForDate(card, scheduledDate);
  const openMonth = getCreditCardStatementForDate(card, today).month;
  if (dates.month > openMonth) return { ...dates, status: "future" } as const;
  if (
    dates.month === openMonth ||
    getCreditCardStatement(card, today, records, dates.month).month ===
      dates.month
  ) {
    return { ...dates, status: "available" } as const;
  }
  return { ...dates, status: "unavailable" } as const;
}
