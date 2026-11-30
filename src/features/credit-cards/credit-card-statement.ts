import type { CreditCard } from "./credit-card";

function effectiveDate(year: number, month: number, day: number) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

export function getCurrentCreditCardStatement(card: CreditCard, today: Date) {
  const year = today.getFullYear();
  const month = today.getMonth();
  let closingDate = effectiveDate(year, month, card.closingDay);

  if (closingDate.getDate() < today.getDate()) {
    closingDate = effectiveDate(year, month + 1, card.closingDay);
  }

  const closingYear = closingDate.getFullYear();
  const closingMonth = closingDate.getMonth();
  let dueDate = effectiveDate(closingYear, closingMonth, card.dueDay);

  if (dueDate <= closingDate) {
    dueDate = effectiveDate(closingYear, closingMonth + 1, card.dueDay);
  }

  return { closingDate, dueDate, totalInCents: 0 };
}
