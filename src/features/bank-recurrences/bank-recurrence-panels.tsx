import { Text } from "react-native";

import { getExpenseCategoryLabel } from "../../shared/finance/expense-category";
import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { formatDateOnly } from "../../shared/ui/local-date";
import { TransactionSummary } from "../../shared/ui/transaction-panels";
import {
  getBankRecurrenceFrequencyLabel,
  type BankRecurrenceInput,
} from "./bank-recurrence";

export function BankRecurrenceSummary({
  amountInCents,
}: Pick<BankRecurrenceInput, "amountInCents">) {
  return (
    <TransactionSummary
      label="Amount per charge"
      amountLabel={formatBrlAmount(amountInCents)}
    />
  );
}

export function getBankRecurrenceTermFields(
  recurrence: BankRecurrenceInput,
  accountName: string,
) {
  return [
    { label: "Description", value: recurrence.description },
    { label: "Source account", value: accountName },
    { label: "Category", value: getExpenseCategoryLabel(recurrence.category) },
    {
      label: "Frequency",
      value: getBankRecurrenceFrequencyLabel(recurrence.frequency),
    },
    {
      label: "First charge date",
      value: formatDateOnly(recurrence.firstScheduledDate),
    },
  ];
}

export function BankRecurrenceMessage({ children }: { children: string }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      className="font-body text-body text-muted"
    >
      {children}
    </Text>
  );
}
