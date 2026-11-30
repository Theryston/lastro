import type { BankAccount } from "../bank-accounts/bank-account";
import type { BankTransactionInput } from "./bank-transaction";

export type BankTransactionDraft = {
  amount: string;
  description: string;
  accountId: string;
  date: string;
};

export type BankTransactionFieldErrors = Partial<
  Record<keyof BankTransactionDraft, string>
>;

export function getLocalDateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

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
    accountId: "",
    date: formatMovementDateInput(getLocalDateKey()),
  };
}

export function getSelectedAccount(
  accounts: readonly BankAccount[],
  accountId: string,
) {
  if (!accountId && accounts.length === 1) return accounts[0];
  return accounts.find((account) => account.id === accountId);
}

export function reviewReceivedTransfer(
  draft: BankTransactionDraft,
  accounts: readonly BankAccount[],
):
  | { errors: BankTransactionFieldErrors }
  | { transaction: BankTransactionInput } {
  const errors: BankTransactionFieldErrors = {};
  const amountInCents = parseAmountInCents(draft.amount);
  const description = draft.description.trim();
  const account = getSelectedAccount(accounts, draft.accountId);
  const movementDate = parseMovementDate(draft.date);

  if (amountInCents === undefined) {
    errors.amount =
      "Enter an amount greater than zero with up to two decimal places.";
  }
  if (!description) errors.description = "Enter a description.";
  if (!account) errors.accountId = "Select a destination account.";
  if (!movementDate) errors.date = "Enter a valid date in DD/MM/YYYY format.";
  else if (movementDate > getLocalDateKey()) {
    errors.date = "The receipt date cannot be in the future.";
  }

  if (
    amountInCents === undefined ||
    !description ||
    !account ||
    !movementDate ||
    errors.date
  ) {
    return { errors };
  }

  return {
    transaction: {
      direction: "credit",
      category: "transfers",
      amountInCents,
      description,
      accountId: account.id,
      movementDate,
    },
  };
}
