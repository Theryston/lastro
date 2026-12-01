import {
  getExpenseCategoryLabel,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";
import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import {
  getRecurrenceFrequencyLabel,
  type RecurrenceFrequency,
} from "../../shared/finance/recurrence-calendar";
import { formatDateOnly } from "../../shared/ui/local-date";
import { TransactionSummary } from "../../shared/ui/transaction-panels";

export function FixedCostSummary({ amountInCents }: { amountInCents: number }) {
  return (
    <TransactionSummary
      label="Amount per charge"
      amountLabel={formatBrlAmount(amountInCents)}
    />
  );
}

export function getFixedCostTermFields(
  recurrence: {
    description: string;
    category: ExpenseCategory;
    frequency: RecurrenceFrequency;
    firstScheduledDate: string;
  },
  source: { label: string; value: string },
) {
  return [
    { label: "Description", value: recurrence.description },
    source,
    { label: "Category", value: getExpenseCategoryLabel(recurrence.category) },
    {
      label: "Frequency",
      value: getRecurrenceFrequencyLabel(recurrence.frequency),
    },
    {
      label: "First charge date",
      value: formatDateOnly(recurrence.firstScheduledDate),
    },
  ];
}
