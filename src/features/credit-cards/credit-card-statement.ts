import { dateFromLocalKey, getLocalDateKey } from "../../shared/ui/local-date";
import type { CreditCard } from "./credit-card";
import type { CreditCardPurchase } from "./credit-card-purchase";

function effectiveDate(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setFullYear(year, month + 1, 0);
  date.setDate(Math.min(day, date.getDate()));
  date.setHours(0, 0, 0, 0);
  return date;
}

function getClosingDate(card: CreditCard, date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const closingDate = effectiveDate(year, month, card.closingDay);
  return date.getDate() <= closingDate.getDate()
    ? closingDate
    : effectiveDate(year, month + 1, card.closingDay);
}

function getClosingMonth(closingDate: Date) {
  return getLocalDateKey(closingDate).slice(0, 7);
}

export function getCreditCardStatementForDate(card: CreditCard, date: Date) {
  const closingDate = getClosingDate(card, date);
  const closingYear = closingDate.getFullYear();
  const closingMonth = closingDate.getMonth();
  let dueDate = effectiveDate(closingYear, closingMonth, card.dueDay);

  if (dueDate <= closingDate) {
    dueDate = effectiveDate(closingYear, closingMonth + 1, card.dueDay);
  }

  return { closingDate, dueDate, month: getClosingMonth(closingDate) };
}

export type CreditCardStatement = ReturnType<
  typeof getCreditCardStatementForDate
> & {
  status: "Open" | "Closed";
  previousMonth: string | undefined;
  nextMonth: string | undefined;
  purchases: readonly CreditCardPurchase[];
  totalInCents: bigint;
};

export function getCreditCardStatement(
  card: CreditCard,
  today: Date,
  purchases: readonly CreditCardPurchase[],
  requestedMonth?: string,
): CreditCardStatement {
  const openDates = getCreditCardStatementForDate(card, today);
  const purchasesByMonth = new Map<string, CreditCardPurchase[]>([
    [openDates.month, []],
  ]);

  for (const purchase of purchases) {
    if (purchase.cardId !== card.id) continue;
    const closingDate = getClosingDate(
      card,
      dateFromLocalKey(purchase.purchaseDate),
    );
    const month = getClosingMonth(closingDate);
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
  const dates =
    month === openDates.month
      ? openDates
      : getCreditCardStatementForDate(card, dateFromLocalKey(`${month}-01`));

  return {
    ...dates,
    status: month === openDates.month ? "Open" : "Closed",
    previousMonth: months[monthIndex - 1],
    nextMonth: months[monthIndex + 1],
    purchases: statementPurchases,
    totalInCents: statementPurchases.reduce(
      (total, purchase) => total + BigInt(purchase.amountInCents),
      0n,
    ),
  };
}
