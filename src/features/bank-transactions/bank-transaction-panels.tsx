import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";

import { BackLink } from "../../shared/ui/back-link";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import { formatAccountBalance } from "../bank-accounts/bank-account";
import {
  getSignedAmountInCents,
  getTransactionCategoryLabel,
  getTransactionTypeLabel,
  type BankTransactionInput,
} from "./bank-transaction";
import { bankTransactionEntryLabels } from "./bank-transaction-entry";

export function BankTransactionPage({
  title,
  onBack,
  backDisabled,
  children,
}: PropsWithChildren<{
  title: string;
  onBack: () => void;
  backDisabled?: boolean;
}>) {
  return (
    <Page
      title={title}
      includeBottomInset
      navigation={
        <BackLink
          label="Back"
          accessibilityLabel="Go back"
          disabled={backDisabled}
          onPress={onBack}
        />
      }
    >
      {children}
    </Page>
  );
}

export function BankTransactionSummary({
  label,
  amountInCents,
}: {
  label: string;
  amountInCents: number;
}) {
  return (
    <Card tone="summary">
      <Text className="font-body text-body text-light">{label}</Text>
      <Text className="mt-2 font-emphasis text-title text-surface">
        {formatAccountBalance(amountInCents)}
      </Text>
    </Card>
  );
}

export function BankTransactionFields({
  transaction,
  accountName,
}: {
  transaction: BankTransactionInput;
  accountName: string;
}) {
  const labels = bankTransactionEntryLabels[transaction.direction];
  const rows = [
    { label: "Description", value: transaction.description },
    {
      label: "Category",
      value: getTransactionCategoryLabel(transaction.category),
    },
    { label: labels.account, value: accountName },
    { label: labels.date, value: formatDateOnly(transaction.movementDate) },
  ];

  return (
    <Card>
      {rows.map(({ label, value }, index) => (
        <View
          key={label}
          className={`flex-row items-start justify-between gap-3 py-2 ${index === 0 ? "" : "border-t border-line"}`}
        >
          <Text className="shrink font-body text-body text-muted">{label}</Text>
          <Text className="max-w-[60%] shrink text-right font-emphasis text-body text-ink">
            {value}
          </Text>
        </View>
      ))}
    </Card>
  );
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
    <BankTransactionPage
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
    </BankTransactionPage>
  );
}
