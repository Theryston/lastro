import { getLocalDateKey } from "../../shared/ui/local-date";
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

export function getCurrentCreditCardStatement(
  card: CreditCard,
  today: Date,
  purchases: readonly CreditCardPurchase[] = [],
) {
  const dates = getCreditCardStatementForDate(card, today);
  const close = getLocalDateKey(dates.closingDate);
  const previousClose = getLocalDateKey(dates.previousClosingDate);
  const statementPurchases = purchases.filter(
    (purchase) =>
      purchase.cardId === card.id &&
      purchase.purchaseDate > previousClose &&
      purchase.purchaseDate <= close,
  );

  return {
    ...dates,
    month: close.slice(0, 7),
    purchases: statementPurchases,
    totalInCents: statementPurchases.reduce(
      (total, purchase) => total + BigInt(purchase.amountInCents),
      0n,
    ),
  };
}
