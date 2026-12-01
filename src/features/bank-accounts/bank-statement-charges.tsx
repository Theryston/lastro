import { useRouter } from "expo-router";
import { Text, View } from "react-native";

import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import { TransactionRow } from "../../shared/ui/transaction-row";
import {
  bankRecurrenceStatusLabels,
  getBankRecurrenceFrequencyLabel,
  type BankRecurrenceCharge,
} from "../bank-recurrences/bank-recurrence";
import { getBankRecurrenceChargeHref } from "../bank-recurrences/bank-recurrence-routes";
import { getBankAccountName, type BankAccount } from "./bank-account";

export function BankStatementCharges({
  title,
  charges,
  accounts = [],
}: {
  title: string;
  charges: readonly BankRecurrenceCharge[];
  accounts?: readonly BankAccount[];
}) {
  const router = useRouter();

  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-emphasis text-section text-ink"
      >
        {title}
      </Text>
      <Card>
        {charges.length ? (
          charges.map((charge, index) => {
            const account = accounts.find(({ id }) => id === charge.accountId);
            const detail = [
              formatDateOnly(charge.scheduledDate),
              getBankRecurrenceFrequencyLabel(charge.frequency),
              bankRecurrenceStatusLabels[charge.status],
            ];
            if (account) detail.push(getBankAccountName(account, accounts));

            return (
              <TransactionRow
                key={`${charge.recurrenceId}/${charge.scheduledDate}`}
                title={charge.description}
                detail={detail.join(" · ")}
                amount={formatBrlAmount(-charge.amountInCents)}
                showSeparator={index < charges.length - 1}
                tone="negative"
                icon={
                  <Text className="font-emphasis text-section text-negative">
                    ↗
                  </Text>
                }
                onPress={() => router.push(getBankRecurrenceChargeHref(charge))}
              />
            );
          })
        ) : (
          <Text className="font-body text-body text-muted">
            No scheduled charges this month.
          </Text>
        )}
      </Card>
    </View>
  );
}
