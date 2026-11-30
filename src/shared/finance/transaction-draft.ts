import {
  formatLocalDateInput,
  getLocalDateKey,
  isLocalDateOnOrAfter,
  parseLocalDateInput,
} from "./local-date";
import { parsePositiveBrlAmountInCents } from "./parse-brl-amount";

export type TransactionDraft = {
  amount: string;
  description: string;
  category: string;
  date: string;
};

type TransactionFieldErrors = Partial<
  Record<"amount" | "description" | "date", string>
>;

export function createTransactionDraft(): TransactionDraft {
  return {
    amount: "",
    description: "",
    category: "",
    date: formatLocalDateInput(getLocalDateKey()),
  };
}

export function reviewTransactionDraft(
  draft: TransactionDraft,
  dateLabel: string,
  today = getLocalDateKey(),
  dateRange: "through-today" | "from-today" = "through-today",
) {
  const errors: TransactionFieldErrors = {};
  const amountInCents = parsePositiveBrlAmountInCents(draft.amount);
  const description = draft.description.trim();
  const date = parseLocalDateInput(draft.date);

  if (amountInCents === undefined) {
    errors.amount =
      "Enter an amount greater than zero with up to two decimal places.";
  }
  if (!description) errors.description = "Enter a description.";
  if (!date) errors.date = "Enter a valid date in DD/MM/YYYY format.";
  else if (dateRange === "through-today" && date > today) {
    errors.date = `The ${dateLabel.toLowerCase()} cannot be in the future.`;
  } else if (dateRange === "from-today" && !isLocalDateOnOrAfter(date, today)) {
    errors.date = `The ${dateLabel.toLowerCase()} must be today or later.`;
  }

  if (amountInCents === undefined || !description || !date || errors.date) {
    return { errors };
  }
  return { fields: { amountInCents, description, date } };
}
