import { isExpenseCategory, type ExpenseCategory } from "./expense-category";
import { isLocalDateOnOrAfter } from "./local-date";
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
  category: ExpenseCategory;
  amountInCents: number;
  frequency: RecurrenceFrequency;
  firstScheduledDate: string;
};

export type RecurrenceDraft = TransactionDraft & { frequency: string };

export class RecurrenceDateError extends Error {
  constructor() {
    super("The first charge date must be today or later.");
  }
}

export function validateRecurrenceTerms(terms: RecurrenceTerms, today: string) {
  if (
    !terms.description.trim() ||
    !Number.isSafeInteger(terms.amountInCents) ||
    terms.amountInCents <= 0 ||
    !isExpenseCategory(terms.category) ||
    !isRecurrenceFrequency(terms.frequency)
  ) {
    throw new Error("Enter valid fixed cost details.");
  }
  if (!isLocalDateOnOrAfter(terms.firstScheduledDate, today)) {
    throw new RecurrenceDateError();
  }
}

export function reviewRecurrenceDraft(draft: RecurrenceDraft, today: string) {
  const reviewed = reviewTransactionDraft(
    draft,
    "First charge date",
    today,
    "from-today",
  );
  const { category, frequency } = draft;
  const errors: Partial<Record<keyof RecurrenceDraft, string>> = {
    ...reviewed.errors,
  };
  const validCategory = isExpenseCategory(category);
  const validFrequency = isRecurrenceFrequency(frequency);

  if (!validCategory) errors.category = "Select an expense category.";
  if (!validFrequency) errors.frequency = "Select a frequency.";
  if (!reviewed.fields || !validCategory || !validFrequency) return { errors };

  const { date, ...fields } = reviewed.fields;
  return {
    terms: { ...fields, category, frequency, firstScheduledDate: date },
  };
}
