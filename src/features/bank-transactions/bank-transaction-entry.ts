import { getLocalDateKey } from "../../shared/ui/local-date";
import type { BankAccount } from "../bank-accounts/bank-account";
import {
  bankExpenseCategories,
  type BankTransaction,
  type BankTransactionDirection,
  type BankTransactionInput,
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

function parseAmountInCents(amount: string) {
  const match = /^(\d*)(?:[,.](\d{1,2}))?$/.exec(amount.trim());
  if (!match) return undefined;

  const [, whole, fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : undefined;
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

export function reviewBankTransaction(
  direction: BankTransactionDirection,
  draft: BankTransactionDraft,
  accounts: readonly BankAccount[],
):
  | { errors: BankTransactionFieldErrors }
  | { transaction: BankTransactionInput } {
  const errors: BankTransactionFieldErrors = {};
  const amountInCents = parseAmountInCents(draft.amount);
  const description = draft.description.trim();
  const category =
    direction === "credit"
      ? "transfers"
      : bankExpenseCategories.find((category) => category === draft.category);
  const account = getSelectedAccount(accounts, draft.accountId);
  const movementDate = parseMovementDate(draft.date);

  if (amountInCents === undefined) {
    errors.amount =
      "Enter an amount greater than zero with up to two decimal places.";
  }
  if (!description) errors.description = "Enter a description.";
  if (!category) errors.category = "Select an expense category.";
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
    !category ||
    !account ||
    !movementDate ||
    errors.date
  ) {
    return { errors };
  }

  return {
    transaction: {
      direction,
      category,
      amountInCents,
      description,
      accountId: account.id,
      movementDate,
    },
  };
}
