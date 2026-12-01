import { Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { formatAccountBalance } from "../bank-accounts/bank-account";
import { CategoryValue } from "../categories/category-value";
import {
  getSignedAmountInCents,
  getTransactionTypeLabel,
  type BankTransactionInput,
  type BankTransactionRecord,
} from "./bank-transaction";
import { bankTransactionEntryLabels } from "./bank-transaction-entry";

export { TransactionPage as BankTransactionPage } from "../../shared/ui/transaction-panels";

export function BankTransactionSummary({
  label,
  amountInCents,
  confirmed,
}: {
  label: string;
  amountInCents: number;
  confirmed?: boolean;
}) {
  return (
    <TransactionSummary
      label={label}
      amountLabel={formatAccountBalance(amountInCents)}
      confirmed={confirmed}
    />
  );
}

export function BankTransactionFields({
  transaction,
  accountName,
  includeDescription = true,
}: {
  transaction: BankTransactionRecord;
  accountName: string;
  includeDescription?: boolean;
}) {
  const labels = bankTransactionEntryLabels[transaction.direction];
  const rows = [
    ...(!transaction.statementPayment
      ? [
          {
            label: "Category",
            value: <CategoryValue categoryId={transaction.category} />,
          },
        ]
      : []),
    { label: labels.account, value: accountName },
    ...(transaction.recurrenceCharge
      ? [
          {
            label: "Scheduled date",
            value: formatDateOnly(transaction.recurrenceCharge.scheduledDate),
          },
        ]
      : []),
    {
      label: transaction.statementPayment
        ? "Payment date"
        : transaction.recurrenceCharge
          ? "Actual debit date"
          : labels.date,
      value: formatDateOnly(transaction.movementDate),
    },
  ];
  if (includeDescription) {
    rows.unshift({ label: "Description", value: transaction.description });
  }

  return <TransactionFields rows={rows} />;
}

export function BankTransactionReview({
  transaction,
  accountName,
  isSaving,
  saveError,
  onBack,
  onConfirm,
}: {
  transaction: BankTransactionInput;
  accountName: string;
  isSaving: boolean;
  saveError: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <TransactionPage
      title="Review transaction"
      onBack={onBack}
      backDisabled={isSaving}
    >
      <BankTransactionSummary
        label={getTransactionTypeLabel(transaction.direction)}
        amountInCents={getSignedAmountInCents(transaction)}
      />
      <BankTransactionFields
        transaction={transaction}
        accountName={accountName}
      />
      {saveError && (
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-negative"
        >
          Could not save the transaction. Try again.
        </Text>
      )}
      <Button
        label={isSaving ? "Saving transaction…" : "Confirm"}
        disabled={isSaving}
        onPress={onConfirm}
      />
    </TransactionPage>
  );
}
