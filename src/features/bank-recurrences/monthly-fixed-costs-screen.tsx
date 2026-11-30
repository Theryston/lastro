import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Text, View } from "react-native";

import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import { StatementMonthButton } from "../../shared/ui/statement-month-button";
import { TransactionRow } from "../../shared/ui/transaction-row";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import {
  bankRecurrenceStatusLabels,
  getBankRecurrenceFrequencyLabel,
} from "./bank-recurrence";
import { BankRecurrenceMessage } from "./bank-recurrence-panels";
import {
  getBankRecurrenceChargeHref,
  getBankRecurrenceHref,
} from "./bank-recurrence-routes";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";
import { useBankRecurrences } from "./use-bank-recurrences";

const fixedCostIcon = (
  <Image
    accessible={false}
    source={require("../../shared/ui/assets/fixed-costs.png")}
    tintColor={colors.positive}
  />
);

export default function MonthlyFixedCostsScreen() {
  const router = useRouter();
  const today = useLocalToday();
  const accounts = useBankAccounts();
  const history = useBankTransactions();
  const recurrences = useBankRecurrences();
  const [requestedMonth, setRequestedMonth] = useState<string>();

  if (
    accounts.status !== "ready" ||
    history.status !== "ready" ||
    recurrences.status !== "ready"
  ) {
    const failed =
      accounts.status === "failed" ||
      history.status === "failed" ||
      recurrences.status === "failed";

    return (
      <Page title="Monthly fixed costs" date={today}>
        <Card>
          <BankRecurrenceMessage>
            {failed ? "Could not load fixed costs." : "Loading fixed costs…"}
          </BankRecurrenceMessage>
        </Card>
      </Page>
    );
  }

  const {
    firstDate,
    previousMonth,
    nextMonth,
    charges,
    endedRecurrences,
    chargeCount,
    totalInCents,
  } = getMonthlyFixedCosts(
    recurrences.recurrences,
    history.transactions,
    today,
    requestedMonth,
    recurrences.skips,
  );
  const total = formatBrlAmount(totalInCents);
  const bankAccounts = accounts.accounts;

  function getSourceAccountName(accountId: string) {
    const account = bankAccounts.find(({ id }) => id === accountId);
    return account
      ? getBankAccountName(account, bankAccounts)
      : "Account unavailable";
  }

  return (
    <Page title="Monthly fixed costs" date={today}>
      <Card tone="summary">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            accessibilityLiveRegion="polite"
            className="shrink font-emphasis text-body text-light"
          >
            {formatDateOnlyMonth(firstDate)}
          </Text>
          <View className="flex-row">
            <StatementMonthButton
              direction="previous"
              label="Previous month"
              tone="summary"
              onPress={
                previousMonth
                  ? () => setRequestedMonth(previousMonth)
                  : undefined
              }
            />
            <StatementMonthButton
              direction="next"
              label="Next month"
              tone="summary"
              onPress={
                nextMonth ? () => setRequestedMonth(nextMonth) : undefined
              }
            />
          </View>
        </View>
        <Text className="font-emphasis text-title text-surface">{total}</Text>
        <Text className="mt-2 font-body text-caption text-light">
          {chargeCount} {chargeCount === 1 ? "charge" : "charges"}
        </Text>
      </Card>
      <View className="gap-2">
        <View className="flex-row items-center justify-between gap-3">
          <Text
            accessibilityRole="header"
            className="shrink font-emphasis text-section text-ink"
          >
            Bank account debits
          </Text>
          <Text className="max-w-[45%] text-right font-emphasis text-body text-ink">
            {total}
          </Text>
        </View>
        <Card>
          {charges.length ? (
            charges.map((charge) => {
              const schedule = [
                formatDateOnly(charge.scheduledDate),
                bankRecurrenceStatusLabels[charge.status],
              ].join(" · ");
              const terms = [
                getBankRecurrenceFrequencyLabel(charge.frequency),
                getSourceAccountName(charge.accountId),
              ].join(" · ");

              return (
                <TransactionRow
                  key={`${charge.recurrenceId}/${charge.scheduledDate}`}
                  title={charge.description}
                  detail={`${schedule}\n${terms}`}
                  amount={formatBrlAmount(charge.amountInCents)}
                  icon={fixedCostIcon}
                  onPress={() =>
                    router.push(getBankRecurrenceChargeHref(charge))
                  }
                />
              );
            })
          ) : (
            <BankRecurrenceMessage>
              No fixed costs this month.
            </BankRecurrenceMessage>
          )}
        </Card>
      </View>
      {endedRecurrences.length > 0 && (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-emphasis text-section text-ink"
          >
            Ended recurrences
          </Text>
          <Card>
            {endedRecurrences.map((recurrence) => (
              <TransactionRow
                key={recurrence.id}
                title={recurrence.description}
                detail={`Ended ${formatDateOnly(recurrence.endedOn)} · ${getSourceAccountName(recurrence.accountId)}`}
                amount={formatBrlAmount(recurrence.amountInCents)}
                icon={fixedCostIcon}
                onPress={() =>
                  router.push(getBankRecurrenceHref(recurrence.id))
                }
              />
            ))}
          </Card>
        </View>
      )}
    </Page>
  );
}
