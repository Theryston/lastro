import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  createTransactionDraft,
  reviewTransactionDraft,
  type TransactionDraft,
} from "../../shared/finance/transaction-draft";
import type { BankAccount } from "../bank-accounts/bank-account";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import {
  isBankRecurrenceFrequency,
  type BankRecurrenceInput,
} from "./bank-recurrence";

export type BankRecurrenceDraft = TransactionDraft & {
  accountId: string;
  frequency: string;
};

export type BankRecurrenceFieldErrors = Partial<
  Record<keyof BankRecurrenceDraft, string>
>;

export function createBankRecurrenceDraft(): BankRecurrenceDraft {
  return { ...createTransactionDraft(), accountId: "", frequency: "monthly" };
}

export function reviewBankRecurrence(
  draft: BankRecurrenceDraft,
  accounts: readonly BankAccount[],
  today = getLocalDateKey(),
):
  | { errors: BankRecurrenceFieldErrors; recurrence?: never }
  | { errors?: never; recurrence: BankRecurrenceInput } {
  const reviewed = reviewTransactionDraft(
    draft,
    "First charge date",
    today,
    "from-today",
  );
  const account = getSelectedAccount(accounts, draft.accountId);
  const { category, frequency } = draft;
  const errors: BankRecurrenceFieldErrors = { ...reviewed.errors };
  const validCategory = isExpenseCategory(category);
  const validFrequency = isBankRecurrenceFrequency(frequency);

  if (!account) errors.accountId = "Select a source account.";
  if (!validCategory) errors.category = "Select an expense category.";
  if (!validFrequency) errors.frequency = "Select a frequency.";
  if (!reviewed.fields || !account || !validCategory || !validFrequency) {
    return { errors };
  }

  const { date, ...fields } = reviewed.fields;
  return {
    recurrence: {
      ...fields,
      accountId: account.id,
      category,
      frequency,
      firstScheduledDate: date,
    },
  };
}
