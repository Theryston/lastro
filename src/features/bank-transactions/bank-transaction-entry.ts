import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import { getLocalDateKey } from "../../shared/ui/local-date";
import type { BankAccount } from "../bank-accounts/bank-account";
import {
  isBankExpenseCategory,
  type BankTransaction,
  type BankTransactionDirection,
  type BankTransactionInput,
  type BankTransactionKind,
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

export function formatMovementDateInput(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function parseMovementDate(date: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
  if (!match) return undefined;

  const [, day, month, year] = match;
  const dateKey = `${year}-${month}-${day}`;
  const parsed = new Date(dateKey + "T00:00:00Z");
  if (
    year === "0000" ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateKey
  ) {
    return undefined;
  }
  return dateKey;
}

export function createBankTransactionDraft(): BankTransactionDraft {
  return {
    amount: "",
    description: "",
    category: "",
    accountId: "",
    date: formatMovementDateInput(getLocalDateKey()),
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
    date: formatMovementDateInput(transaction.movementDate),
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
  if (isBankExpenseCategory(category)) return { direction, category };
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
  const movementDate = parseMovementDate(draft.date);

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
