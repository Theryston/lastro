import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  reviewTransactionDraft,
  type TransactionDraft,
} from "../../shared/finance/transaction-draft";
import type { CreditCard } from "./credit-card";
import type { CreditCardPurchaseInput } from "./credit-card-purchase";
import { getCreditCardStatementForDate } from "./credit-card-statement";

export type CreditCardPurchaseDraft = TransactionDraft & { cardId: string };

export const purchaseDateLabel = "Purchase date";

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
  | {
      purchase: CreditCardPurchaseInput;
      closingDate: string;
      statementMonth: string;
      card: CreditCard;
    } {
  const reviewed = reviewTransactionDraft(
    draft,
    purchaseDateLabel,
    getLocalDateKey(today),
  );
  const category = isExpenseCategory(draft.category)
    ? draft.category
    : undefined;
  const card = getSelectedCreditCard(cards, draft.cardId);
  if (!reviewed.fields || !category || !card) {
    const errors: CreditCardPurchaseErrors = { ...reviewed.errors };
    if (!category) errors.category = "Select an expense category.";
    if (!card) errors.cardId = "Select a credit card.";
    return { errors };
  }

  const { date: purchaseDate, ...fields } = reviewed.fields;
  const { closingDate, month: statementMonth } = getCreditCardStatementForDate(
    card,
    purchaseDate,
  );
  return {
    purchase: {
      cardId: card.id,
      ...fields,
      category,
      purchaseDate,
    },
    closingDate,
    statementMonth,
    card,
  };
}
