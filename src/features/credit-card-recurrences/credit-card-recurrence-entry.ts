import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  reviewRecurrenceDraft,
  type RecurrenceDraft,
} from "../../shared/finance/recurrence-terms";
import type { CreditCard } from "../credit-cards/credit-card";
import { getSelectedCreditCard } from "../credit-cards/credit-card-purchase-entry";
import type { CreditCardRecurrenceInput } from "./credit-card-recurrence";

export type CreditCardRecurrenceDraft = RecurrenceDraft & {
  cardId: string;
};

export type CreditCardRecurrenceFieldErrors = Partial<
  Record<keyof CreditCardRecurrenceDraft, string>
>;

export function reviewCreditCardRecurrence(
  draft: CreditCardRecurrenceDraft,
  cards: readonly CreditCard[],
  today = getLocalDateKey(),
):
  | { errors: CreditCardRecurrenceFieldErrors; recurrence?: never }
  | { errors?: never; recurrence: CreditCardRecurrenceInput } {
  const reviewed = reviewRecurrenceDraft(draft, today);
  const card = getSelectedCreditCard(cards, draft.cardId);
  const category = draft.category;
  if (!card || !isExpenseCategory(category) || !reviewed.terms) {
    return {
      errors: {
        ...reviewed.errors,
        ...(!card && { cardId: "Select a credit card." }),
        ...(!isExpenseCategory(category) && {
          category: "Select an expense category.",
        }),
      },
    };
  }
  return { recurrence: { ...reviewed.terms, category, cardId: card.id } };
}
