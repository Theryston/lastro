import {
  getCreditCardRecurrenceCharges,
  type CreditCardRecurrence,
  type CreditCardRecurrenceCharge,
} from "../credit-card-recurrences/credit-card-recurrence";
import type { StatementPaymentDebit } from "../bank-transactions/bank-transaction";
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
  return day <= closingDate.getUTCDate()
    ? closingDate
    : effectiveDate(year, month, card.closingDay);
}

function getDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function getCreditCardStatementForDate(card: CreditCard, date: string) {
  const closingDate = getClosingDate(card, date);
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
  firstDate.setUTCDate(firstDate.getUTCDate() + 1);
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

function getStatementPaidAmounts(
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
  for (const event of events) {
    const amount = BigInt(event.amountInCents);
    const remaining = remainingByMonth.get(event.month) ?? 0n;
    if (event.kind === "purchase") {
      remainingByMonth.set(event.month, remaining + amount);
      continue;
    }
    const covered = amount > remaining ? remaining : amount;
    remainingByMonth.set(event.month, remaining - covered);
    paidByMonth.set(
      event.month,
      (paidByMonth.get(event.month) ?? 0n) + covered,
    );
  }
  return paidByMonth;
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
  paymentStatus: "Partially paid" | "Paid" | undefined;
} & (
    | { status: "Open"; forecast: CreditCardStatementForecast }
    | { status: "Closed" | "Overdue" }
  );

export function getCreditCardStatement(
  card: CreditCard,
  today: string,
  records: readonly CreditCardPurchaseRecord[],
  requestedMonth?: string,
  recurrences: readonly CreditCardRecurrence[] = [],
  payments: readonly CreditCardStatementPayment[] = [],
): CreditCardStatement {
  const openDates = getCreditCardStatementForDate(card, today);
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
  const effectivePayments = payments.filter(
    ({ statementPayment, movementDate }) =>
      statementPayment.cardId === card.id && movementDate <= today,
  );
  const paidInCents =
    getStatementPaidAmounts(purchasesByMonth, effectivePayments).get(month) ??
    0n;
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
    purchases: statementPurchases,
    totalInCents,
    paidInCents,
    remainingBalanceInCents,
    paymentStatus,
  } as const;
  if (month !== openDates.month) {
    const dates = getCreditCardStatementForDate(card, `${month}-01`);
    return {
      ...dates,
      ...totals,
      status:
        remainingBalanceInCents > 0n && today > dates.dueDate
          ? "Overdue"
          : "Closed",
    };
  }

  const charges = getCreditCardRecurrenceCharges(
    recurrences.filter(({ cardId }) => cardId === card.id),
    {
      from: openDates.firstDate,
      through: openDates.closingDate,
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
