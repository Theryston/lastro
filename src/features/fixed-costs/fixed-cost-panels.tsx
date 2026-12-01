import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { getRecurrenceFrequencyLabel } from "../../shared/finance/recurrence-calendar";
import type { RecurrenceTerms } from "../../shared/finance/recurrence-terms";
import { formatDateOnly } from "../../shared/ui/local-date";
import { TransactionSummary } from "../../shared/ui/transaction-panels";
import { CategoryValue } from "../categories/category-value";

export function FixedCostSummary({ amountInCents }: { amountInCents: number }) {
  return (
    <TransactionSummary
      label="Amount per charge"
      amountLabel={formatBrlAmount(amountInCents)}
    />
  );
}

export function getFixedCostTermFields(
  recurrence: RecurrenceTerms,
  source: { label: string; value: string },
) {
  return [
    { label: "Description", value: recurrence.description },
    source,
    {
      label: "Category",
      value: <CategoryValue categoryId={recurrence.category} />,
    },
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
