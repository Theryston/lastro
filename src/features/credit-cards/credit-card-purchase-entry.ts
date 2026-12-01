import { formatBrlAmountInput } from "../../shared/finance/format-brl-amount";
import {
  formatLocalDateInput,
  getLocalDateKey,
} from "../../shared/finance/local-date";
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

export function createCreditCardPurchaseEditDraft(
  purchase: CreditCardPurchaseInput,
): CreditCardPurchaseDraft {
  return {
    cardId: purchase.cardId,
    amount: formatBrlAmountInput(purchase.amountInCents),
    description: purchase.description,
    category: purchase.category ?? "",
    date: formatLocalDateInput(purchase.purchaseDate),
  };
}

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
  const card = getSelectedCreditCard(cards, draft.cardId);
  if (!reviewed.fields || !card) {
    const errors: CreditCardPurchaseErrors = { ...reviewed.errors };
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
      category: draft.category || undefined,
      purchaseDate,
    },
    closingDate,
    statementMonth,
    card,
  };
}
