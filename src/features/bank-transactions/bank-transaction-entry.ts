import { formatBrlAmountInput } from "../../shared/finance/format-brl-amount";
import { formatLocalDateInput } from "../../shared/finance/local-date";
import {
  reviewTransactionDraft,
  type TransactionDraft,
} from "../../shared/finance/transaction-draft";
import type { BankAccount } from "../bank-accounts/bank-account";
import type {
  BankTransactionDirection,
  BankTransactionInput,
  OrdinaryBankTransactionRecord,
} from "./bank-transaction";

export type BankTransactionDraft = TransactionDraft & { accountId: string };

export type BankTransactionFieldErrors = Partial<
  Record<keyof BankTransactionDraft, string>
>;

export const bankTransactionEntryLabels = {
  credit: { account: "Destination account", date: "Receipt date" },
  debit: { account: "Source account", date: "Expense date" },
} as const;

export function createBankTransactionEditDraft(
  transaction: OrdinaryBankTransactionRecord,
): BankTransactionDraft {
  return {
    amount: formatBrlAmountInput(transaction.amountInCents),
    description: transaction.description,
    category: transaction.category ?? "",
    accountId: transaction.accountId,
    date: formatLocalDateInput(transaction.movementDate),
  };
}

export function getSelectedAccount(
  accounts: readonly BankAccount[],
  accountId: string,
) {
  if (!accountId && accounts.length === 1) return accounts[0];
  return accounts.find((account) => account.id === accountId);
}

export function reviewBankTransaction(
  direction: BankTransactionDirection,
  draft: BankTransactionDraft,
  accounts: readonly BankAccount[],
):
  | { errors: BankTransactionFieldErrors }
  | { transaction: BankTransactionInput } {
  const reviewed = reviewTransactionDraft(
    draft,
    bankTransactionEntryLabels[direction].date,
  );
  const account = getSelectedAccount(accounts, draft.accountId);

  if (!reviewed.fields || !account) {
    const errors: BankTransactionFieldErrors = { ...reviewed.errors };
    if (!account) {
      errors.accountId =
        direction === "credit"
          ? "Select a destination account."
          : "Select a source account.";
    }
    return { errors };
  }

  const { date: movementDate, ...fields } = reviewed.fields;
  return {
    transaction: {
      direction,
      category: draft.category || undefined,
      ...fields,
      accountId: account.id,
      movementDate,
    },
  };
}
