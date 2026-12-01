import {
  formatLocalDateInput,
  getLocalDateKey,
  isLocalDateKey,
  isLocalDateOnOrAfter,
} from "../../shared/finance/local-date";
import {
  reviewRecurrenceDraft,
  type RecurrenceDraft,
} from "../../shared/finance/recurrence-terms";
import type { CreditCard } from "../credit-cards/credit-card";
import { getSelectedCreditCard } from "../credit-cards/credit-card-purchase-entry";
import { getCreditCardStatementForDate } from "../credit-cards/credit-card-statement";
import type { CreditCardRecurrenceInput } from "./credit-card-recurrence";

export type CreditCardRecurrenceDraft = RecurrenceDraft & {
  cardId: string;
};

export type CreditCardRecurrenceFieldErrors = Partial<
  Record<keyof CreditCardRecurrenceDraft, string>
>;

export function getCreditCardFirstChargeDateError(
  card: CreditCard,
  date: string,
  today: string,
) {
  if (!isLocalDateKey(today)) return "Enter a valid date.";

  const { firstDate } = getCreditCardStatementForDate(card, today);
  if (!isLocalDateOnOrAfter(date, firstDate)) {
    return `The first charge date must be on or after ${formatLocalDateInput(firstDate)}, when the current statement opened.`;
  }
}

export function reviewCreditCardRecurrence(
  draft: CreditCardRecurrenceDraft,
  cards: readonly CreditCard[],
  today = getLocalDateKey(),
):
  | { errors: CreditCardRecurrenceFieldErrors; recurrence?: never }
  | { errors?: never; recurrence: CreditCardRecurrenceInput } {
  const card = getSelectedCreditCard(cards, draft.cardId);
  const reviewed = reviewRecurrenceDraft(draft, (date) =>
    card ? getCreditCardFirstChargeDateError(card, date, today) : undefined,
  );
  if (!card || !reviewed.terms) {
    return {
      errors: {
        ...reviewed.errors,
        ...(!card && { cardId: "Select a credit card." }),
      },
    };
  }
  return { recurrence: { ...reviewed.terms, cardId: card.id } };
}
