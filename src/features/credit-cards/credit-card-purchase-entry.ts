import { isExpenseCategory } from "../../shared/finance/expense-category";
import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import {
  dateFromLocalKey,
  getLocalDateKey,
  parseLocalDateInput,
} from "../../shared/ui/local-date";
import type { CreditCard } from "./credit-card";
import type { CreditCardPurchaseInput } from "./credit-card-purchase";
import { getCreditCardStatementForDate } from "./credit-card-statement";

export type CreditCardPurchaseDraft = {
  amount: string;
  description: string;
  category: string;
  cardId: string;
  date: string;
};

export type CreditCardPurchaseErrors = Partial<
  Record<keyof CreditCardPurchaseDraft, string>
>;

export function getSelectedCreditCard(
  cards: readonly CreditCard[],
  cardId: string,
) {
  if (!cardId && cards.length === 1) return cards[0];
  return cards.find((card) => card.id === cardId);
}

export function reviewCreditCardPurchase(
  draft: CreditCardPurchaseDraft,
  cards: readonly CreditCard[],
  today: Date,
):
  | { errors: CreditCardPurchaseErrors }
  | { purchase: CreditCardPurchaseInput; closingDate: Date; card: CreditCard } {
  const errors: CreditCardPurchaseErrors = {};
  const amountInCents = parsePositiveBrlAmountInCents(draft.amount);
  const description = draft.description.trim();
  const category = isExpenseCategory(draft.category)
    ? draft.category
    : undefined;
  const card = getSelectedCreditCard(cards, draft.cardId);
  const purchaseDate = parseLocalDateInput(draft.date);
  const todayKey = getLocalDateKey(today);

  if (amountInCents === undefined) {
    errors.amount =
      "Enter an amount greater than zero with up to two decimal places.";
  }
  if (!description) errors.description = "Enter a description.";
  if (!category) errors.category = "Select an expense category.";
  if (!card) errors.cardId = "Select a credit card.";
  if (!purchaseDate) errors.date = "Enter a valid date in DD/MM/YYYY format.";
  else if (purchaseDate > todayKey)
    errors.date = "The purchase date cannot be in the future.";
  else if (card) {
    const { previousClosingDate } = getCreditCardStatementForDate(card, today);
    if (purchaseDate <= getLocalDateKey(previousClosingDate)) {
      errors.date =
        "This date belongs to an earlier statement cycle. Enter a date within the open cycle.";
    }
  }

  if (
    amountInCents === undefined ||
    !description ||
    !category ||
    !card ||
    !purchaseDate ||
    errors.date
  ) {
    return { errors };
  }

  const { closingDate } = getCreditCardStatementForDate(
    card,
    dateFromLocalKey(purchaseDate),
  );
  return {
    purchase: {
      cardId: card.id,
      amountInCents,
      description,
      category,
      purchaseDate,
    },
    closingDate,
    card,
  };
}
