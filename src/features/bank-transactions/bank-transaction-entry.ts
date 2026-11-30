import { isExpenseCategory } from "../../shared/finance/expense-category";
import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import {
  formatLocalDateInput,
  getLocalDateKey,
  parseLocalDateInput,
} from "../../shared/ui/local-date";
import type { BankAccount } from "../bank-accounts/bank-account";
import type {
  BankTransaction,
  BankTransactionDirection,
  BankTransactionInput,
  BankTransactionKind,
} from "./bank-transaction";

export type BankTransactionDraft = {
  amount: string;
  description: string;
  category: string;
  accountId: string;
  date: string;
};

export type BankTransactionFieldErrors = Partial<
  Record<keyof BankTransactionDraft, string>
>;

export const bankTransactionEntryLabels = {
  credit: { account: "Destination account", date: "Receipt date" },
  debit: { account: "Source account", date: "Expense date" },
} as const;

export function createBankTransactionDraft(): BankTransactionDraft {
  return {
    amount: "",
    description: "",
    category: "",
    accountId: "",
    date: formatLocalDateInput(getLocalDateKey()),
  };
}

export function createBankTransactionEditDraft(
  transaction: BankTransaction,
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
  const errors: BankTransactionFieldErrors = {};
  const amountInCents = parsePositiveBrlAmountInCents(draft.amount);
  const description = draft.description.trim();
  const kind = getTransactionKind(direction, draft.category);
  const account = getSelectedAccount(accounts, draft.accountId);
  const movementDate = parseLocalDateInput(draft.date);

  if (amountInCents === undefined) {
    errors.amount =
      "Enter an amount greater than zero with up to two decimal places.";
  }
  if (!description) errors.description = "Enter a description.";
  if (!kind) errors.category = "Select an expense category.";
  if (!account) {
    errors.accountId =
      direction === "credit"
        ? "Select a destination account."
        : "Select a source account.";
  }
  if (!movementDate) errors.date = "Enter a valid date in DD/MM/YYYY format.";
  else if (movementDate > getLocalDateKey()) {
    errors.date =
      direction === "credit"
        ? "The receipt date cannot be in the future."
        : "The expense date cannot be in the future.";
  }

  if (
    amountInCents === undefined ||
    !description ||
    !kind ||
    !account ||
    !movementDate ||
    errors.date
  ) {
    return { errors };
  }

  return {
    transaction: {
      ...kind,
      amountInCents,
      description,
      accountId: account.id,
      movementDate,
    },
  };
}
