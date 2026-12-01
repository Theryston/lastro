import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getLocalDateKey } from "../../shared/finance/local-date";
import { isRecurrenceFrequency } from "../../shared/finance/recurrence-calendar";
import {
  reviewTransactionDraft,
  type TransactionDraft,
} from "../../shared/finance/transaction-draft";
import type { CreditCard } from "../credit-cards/credit-card";
import { getSelectedCreditCard } from "../credit-cards/credit-card-purchase-entry";
import type { CreditCardRecurrenceInput } from "./credit-card-recurrence";

export type CreditCardRecurrenceDraft = TransactionDraft & {
  cardId: string;
  frequency: string;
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
  const reviewed = reviewTransactionDraft(
    draft,
    "First charge date",
    today,
    "from-today",
  );
  const card = getSelectedCreditCard(cards, draft.cardId);
  const { category, frequency } = draft;
  const errors: CreditCardRecurrenceFieldErrors = { ...reviewed.errors };
  const validCategory = isExpenseCategory(category);
  const validFrequency = isRecurrenceFrequency(frequency);

  if (!card) errors.cardId = "Select a credit card.";
  if (!validCategory) errors.category = "Select an expense category.";
  if (!validFrequency) errors.frequency = "Select a frequency.";
  if (!reviewed.fields || !card || !validCategory || !validFrequency) {
    return { errors };
  }

  const { date, ...fields } = reviewed.fields;
  return {
    recurrence: {
      ...fields,
      cardId: card.id,
      category,
      frequency,
      firstScheduledDate: date,
    },
  };
}
