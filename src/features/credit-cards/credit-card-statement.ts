import type { CreditCard } from "./credit-card";
import type { CreditCardPurchase } from "./credit-card-purchase";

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

  const closingDateKey = getDateKey(closingDate);
  return {
    closingDate: closingDateKey,
    dueDate: getDateKey(dueDate),
    month: closingDateKey.slice(0, 7),
  };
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
  today: string,
  purchases: readonly CreditCardPurchase[],
  requestedMonth?: string,
): CreditCardStatement {
  const openDates = getCreditCardStatementForDate(card, today);
  const purchasesByMonth = new Map<string, CreditCardPurchase[]>([
    [openDates.month, []],
  ]);

  for (const purchase of purchases) {
    if (purchase.cardId !== card.id) continue;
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
  const dates =
    month === openDates.month
      ? openDates
      : getCreditCardStatementForDate(card, `${month}-01`);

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
