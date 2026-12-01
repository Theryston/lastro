import { isExpenseCategory } from "../../shared/finance/expense-category";
import { formatLocalDateInput } from "../../shared/finance/local-date";
import {
  reviewTransactionDraft,
  type TransactionDraft,
} from "../../shared/finance/transaction-draft";
import type { BankAccount } from "../bank-accounts/bank-account";
import type {
  BankTransactionDirection,
  BankTransactionInput,
  BankTransactionKind,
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
  const cents = String(transaction.amountInCents).padStart(3, "0");
  return {
    amount: `${cents.slice(0, -2)},${cents.slice(-2)}`,
    description: transaction.description,
    category: transaction.category,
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

function getTransactionKind(
  direction: BankTransactionDirection,
  category: string,
): BankTransactionKind | undefined {
  if (direction === "credit") return { direction, category: "transfers" };
  if (isExpenseCategory(category)) return { direction, category };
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
  const kind = getTransactionKind(direction, draft.category);
  const account = getSelectedAccount(accounts, draft.accountId);

  if (!reviewed.fields || !kind || !account) {
    const errors: BankTransactionFieldErrors = { ...reviewed.errors };
    if (!kind) errors.category = "Select an expense category.";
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
      ...kind,
      ...fields,
      accountId: account.id,
      movementDate,
    },
  };
}
