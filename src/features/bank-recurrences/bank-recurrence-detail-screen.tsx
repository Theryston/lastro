import { useLocalSearchParams, useRouter } from "expo-router";
import { Text, View } from "react-native";

import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import { TransactionRow } from "../../shared/ui/transaction-row";
import {
  bankRecurrenceStatusLabels,
  getBankRecurrenceHistory,
  getNextBankRecurrenceCharge,
} from "./bank-recurrence";
import {
  BankRecurrenceMessage,
  BankRecurrenceSummary,
  getBankRecurrenceTermFields,
} from "./bank-recurrence-panels";
import { getBankRecurrenceChargeHref } from "./bank-recurrence-routes";
import { useBankRecurrenceDetail } from "./use-bank-recurrence-detail";

export default function BankRecurrenceDetailScreen() {
  const router = useRouter();
  const { recurrenceId } = useLocalSearchParams<{ recurrenceId: string }>();
  const state = useBankRecurrenceDetail(recurrenceId);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/fixed-costs");
  }

  if (state.status !== "ready") {
    return (
      <TransactionPage title="Recurrence details" onBack={goBack}>
        <BankRecurrenceMessage>{state.message}</BankRecurrenceMessage>
      </TransactionPage>
    );
  }

  const { recurrence, today, accountName, transactions, skips } = state;
  const nextCharge = getNextBankRecurrenceCharge(
    recurrence,
    today,
    transactions,
    skips,
  );
  const charges = getBankRecurrenceHistory(
    recurrence,
    today,
    transactions,
    nextCharge?.scheduledDate ?? today,
    skips,
  );

  return (
    <TransactionPage title="Recurrence details" onBack={goBack}>
      <BankRecurrenceSummary amountInCents={recurrence.amountInCents} />
      <TransactionFields
        rows={[
          ...getBankRecurrenceTermFields(recurrence, accountName),
          {
            label: "Next charge",
            value: nextCharge
              ? formatDateOnly(nextCharge.scheduledDate)
              : "No upcoming charge",
          },
        ]}
      />
      {charges.length > 0 && (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-emphasis text-section text-ink"
          >
            Charges
          </Text>
          <Card>
            {charges.map((charge) => (
              <TransactionRow
                key={charge.scheduledDate}
                title={formatDateOnly(charge.scheduledDate)}
                detail={bankRecurrenceStatusLabels[charge.status]}
                amount={formatBrlAmount(charge.amountInCents)}
                icon={
                  <Text className="font-emphasis text-body text-positive">
                    ↻
                  </Text>
                }
                onPress={() => router.push(getBankRecurrenceChargeHref(charge))}
              />
            ))}
          </Card>
        </View>
      )}
    </TransactionPage>
  );
}
