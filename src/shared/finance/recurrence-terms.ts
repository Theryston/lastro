import type { CategoryId } from "../../features/categories/category";
import { isLocalDateKey } from "./local-date";
import {
  isRecurrenceFrequency,
  type RecurrenceFrequency,
} from "./recurrence-calendar";
import {
  reviewTransactionDraft,
  type TransactionDraft,
} from "./transaction-draft";

export type RecurrenceTerms = {
  description: string;
  category?: CategoryId;
  amountInCents: number;
  frequency: RecurrenceFrequency;
  firstScheduledDate: string;
};

export type RecurrenceDraft = TransactionDraft & { frequency: string };

export class RecurrenceDateError extends Error {}

export function validateRecurrenceTerms(terms: RecurrenceTerms) {
  if (
    !terms.description.trim() ||
    !Number.isSafeInteger(terms.amountInCents) ||
    terms.amountInCents <= 0 ||
    !isRecurrenceFrequency(terms.frequency)
  ) {
    throw new Error("Enter valid fixed cost details.");
  }
  if (!isLocalDateKey(terms.firstScheduledDate)) {
    throw new RecurrenceDateError("Enter a valid date in DD/MM/YYYY format.");
  }
}

export function reviewRecurrenceDraft(
  draft: RecurrenceDraft,
  validateDate: (date: string) => string | undefined = () => undefined,
) {
  const { category, frequency } = draft;
  const validFrequency = isRecurrenceFrequency(frequency);
  const reviewed = reviewTransactionDraft(
    draft,
    "First charge date",
    undefined,
    validateDate,
  );
  const errors: Partial<Record<keyof RecurrenceDraft, string>> = {
    ...reviewed.errors,
  };

  if (!validFrequency) errors.frequency = "Select a frequency.";
  if (!reviewed.fields || !validFrequency) return { errors };

  const { date, ...fields } = reviewed.fields;
  return {
    terms: {
      ...fields,
      category: category || undefined,
      frequency,
      firstScheduledDate: date,
    },
  };
}
