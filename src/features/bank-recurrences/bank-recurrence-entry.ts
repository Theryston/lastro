import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  reviewRecurrenceDraft,
  type RecurrenceDraft,
} from "../../shared/finance/recurrence-terms";
import type { BankAccount } from "../bank-accounts/bank-account";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import type { BankRecurrenceInput } from "./bank-recurrence";

export type BankRecurrenceDraft = RecurrenceDraft & {
  accountId: string;
};

export type BankRecurrenceFieldErrors = Partial<
  Record<keyof BankRecurrenceDraft, string>
>;

export function reviewBankRecurrence(
  draft: BankRecurrenceDraft,
  accounts: readonly BankAccount[],
  today = getLocalDateKey(),
):
  | { errors: BankRecurrenceFieldErrors; recurrence?: never }
  | { errors?: never; recurrence: BankRecurrenceInput } {
  const reviewed = reviewRecurrenceDraft(draft, today);
  const account = getSelectedAccount(accounts, draft.accountId);
  if (!account) {
    return {
      errors: { ...reviewed.errors, accountId: "Select a source account." },
    };
  }
  if (!reviewed.terms) return { errors: reviewed.errors };
  return { recurrence: { ...reviewed.terms, accountId: account.id } };
}
