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

export function getCreditCardStatementForDate(card: CreditCard, date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  let closingDate = effectiveDate(year, month, card.closingDay);

  if (closingDate.getDate() < date.getDate()) {
    closingDate = effectiveDate(year, month + 1, card.closingDay);
  }

  const closingYear = closingDate.getFullYear();
  const closingMonth = closingDate.getMonth();
  let dueDate = effectiveDate(closingYear, closingMonth, card.dueDay);

  if (dueDate <= closingDate) {
    dueDate = effectiveDate(closingYear, closingMonth + 1, card.dueDay);
  }

  const previousClosingDate = effectiveDate(
    closingYear,
    closingMonth - 1,
    card.closingDay,
  );
  return { closingDate, dueDate, previousClosingDate };
}

export function getCreditCardStatement(
  card: CreditCard,
  today: Date,
  purchases: readonly CreditCardPurchase[],
  requestedMonth?: string,
) {
  const openDates = getCreditCardStatementForDate(card, today);
  const openMonth = getLocalDateKey(openDates.closingDate).slice(0, 7);
  const dates =
    typeof requestedMonth === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) &&
    requestedMonth >= "0001-01" &&
    requestedMonth < openMonth
      ? getCreditCardStatementForDate(
          card,
          dateFromLocalKey(`${requestedMonth}-01`),
        )
      : openDates;
  const close = getLocalDateKey(dates.closingDate);
  const previousClose = getLocalDateKey(dates.previousClosingDate);
  const statementPurchases = purchases.filter(
    (purchase) =>
      purchase.cardId === card.id &&
      purchase.purchaseDate > previousClose &&
      purchase.purchaseDate <= close,
  );

  const month = close.slice(0, 7);
  const status = month === openMonth ? "Open" : "Closed";
  return {
    ...dates,
    month,
    status,
    purchases: statementPurchases,
    totalInCents: statementPurchases.reduce(
      (total, purchase) => total + BigInt(purchase.amountInCents),
      0n,
    ),
  };
}

export type CreditCardStatement = ReturnType<typeof getCreditCardStatement>;
