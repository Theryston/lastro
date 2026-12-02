import { useLocalSearchParams, useRouter } from "expo-router";
import { Text, View } from "react-native";

import { getCurrentSchedule } from "../../shared/finance/recurrence-schedule";
import { Button } from "../../shared/ui/button";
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
  isOpenBankRecurrenceCharge,
  type BankRecurrenceCharge,
} from "./bank-recurrence";
import { BankRecurrenceManagement } from "./bank-recurrence-management";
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
      <TransactionPage onBack={goBack}>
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

  const openCharges = charges.filter(isOpenBankRecurrenceCharge);
  const history = charges.filter(
    ({ status }) => status === "confirmed" || status === "skipped",
  );
  const { endedOn } = recurrence;
  const terms = { ...recurrence, ...getCurrentSchedule(recurrence) };

  function openCharge(charge: BankRecurrenceCharge) {
    router.push(getBankRecurrenceChargeHref(charge));
  }

  return (
    <TransactionPage onBack={goBack}>
      <BankRecurrenceSummary amountInCents={terms.amountInCents} />
      <TransactionFields
        rows={[
          ...getBankRecurrenceTermFields(terms, accountName),
          { label: "Status", value: endedOn ? "Ended" : "Active" },
          ...(endedOn
            ? [{ label: "End date", value: formatDateOnly(endedOn) }]
            : []),
          {
            label: "Next charge",
            value: nextCharge
              ? formatDateOnly(nextCharge.scheduledDate)
              : "No upcoming charge",
          },
        ]}
      />
      <Button
        label="Edit recurrence"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: "/bank-recurrences/[recurrenceId]/edit",
            params: { recurrenceId },
          })
        }
      />
      {!endedOn && (
        <BankRecurrenceManagement key={recurrence.id} recurrence={recurrence} />
      )}
      <BankRecurrenceChargeList
        title="Outstanding charges"
        emptyMessage="No outstanding charges."
        charges={openCharges}
        onOpenCharge={openCharge}
      />
      <BankRecurrenceChargeList
        title="Charge history"
        emptyMessage="No confirmed or skipped charges."
        charges={history}
        onOpenCharge={openCharge}
      />
    </TransactionPage>
  );
}

function BankRecurrenceChargeList({
  title,
  emptyMessage,
  charges,
  onOpenCharge,
}: {
  title: string;
  emptyMessage: string;
  charges: readonly BankRecurrenceCharge[];
  onOpenCharge: (charge: BankRecurrenceCharge) => void;
}) {
  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-emphasis text-section text-ink"
      >
        {title}
      </Text>
      {charges.length === 0 ? (
        <BankRecurrenceMessage>{emptyMessage}</BankRecurrenceMessage>
      ) : (
        <Card>
          {charges.map((charge, index) => {
            const inactive =
              charge.status === "skipped" || charge.status === "cancelled";
            return (
              <TransactionRow
                key={charge.scheduledDate}
                title={formatDateOnly(charge.scheduledDate)}
                detail={bankRecurrenceStatusLabels[charge.status]}
                amount={formatBrlAmount(charge.amountInCents)}
                showSeparator={index < charges.length - 1}
                tone={inactive ? "neutral" : "negative"}
                icon={
                  <Text
                    className={`font-emphasis text-body ${inactive ? "text-muted" : "text-negative"}`}
                  >
                    ↻
                  </Text>
                }
                onPress={() => onOpenCharge(charge)}
              />
            );
          })}
        </Card>
      )}
    </View>
  );
}
