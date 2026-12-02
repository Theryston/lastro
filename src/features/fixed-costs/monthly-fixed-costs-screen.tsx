import { useRouter } from "expo-router";
import { useState, type ReactElement } from "react";
import { Image, Text, View } from "react-native";

import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { getCurrentSchedule } from "../../shared/finance/recurrence-schedule";
import { getRecurrenceFrequencyLabel } from "../../shared/finance/recurrence-calendar";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatDateOnly } from "../../shared/ui/local-date";
import { MonthSelector } from "../../shared/ui/month-selector";
import { Page } from "../../shared/ui/page";
import { TransactionRow } from "../../shared/ui/transaction-row";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import {
  bankRecurrenceStatusLabels,
  getBankRecurrenceFrequencyLabel,
} from "../bank-recurrences/bank-recurrence";
import { BankRecurrenceMessage } from "../bank-recurrences/bank-recurrence-panels";
import {
  getBankRecurrenceChargeHref,
  getBankRecurrenceHref,
} from "../bank-recurrences/bank-recurrence-routes";
import { useBankRecurrences } from "../bank-recurrences/use-bank-recurrences";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { creditCardRecurrenceStatusLabels } from "../credit-card-recurrences/credit-card-recurrence";
import {
  getCreditCardRecurrenceChargeHref,
  getCreditCardRecurrenceHref,
} from "../credit-card-recurrences/credit-card-recurrence-routes";
import { useCreditCardRecurrences } from "../credit-card-recurrences/use-credit-card-recurrences";
import { getCreditCardNames } from "../credit-cards/credit-card";
import { useCreditCardPurchaseRecords } from "../credit-cards/use-credit-card-purchases";
import { useCreditCards } from "../credit-cards/use-credit-cards";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";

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
  const cards = useCreditCards();
  const bankHistory = useBankTransactions();
  const cardHistory = useCreditCardPurchaseRecords();
  const bankRecurrences = useBankRecurrences();
  const cardRecurrences = useCreditCardRecurrences();
  const [requestedMonth, setRequestedMonth] = useState<string>();

  if (
    accounts.status !== "ready" ||
    cards.status !== "ready" ||
    bankHistory.status !== "ready" ||
    cardHistory.status !== "ready" ||
    bankRecurrences.status !== "ready" ||
    cardRecurrences.status !== "ready"
  ) {
    const failed = [
      accounts,
      cards,
      bankHistory,
      cardHistory,
      bankRecurrences,
      cardRecurrences,
    ].some(({ status }) => status === "failed");

    return (
      <Page>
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
    bank,
    creditCard,
    endedRecurrences,
    chargeCount,
    totalInCents,
  } = getMonthlyFixedCosts({
    today,
    requestedMonth,
    bank: {
      recurrences: bankRecurrences.recurrences,
      transactions: bankHistory.transactions,
      skips: bankRecurrences.skips,
    },
    creditCard: {
      recurrences: cardRecurrences.recurrences,
      records: cardHistory.records,
    },
  });
  const bankAccounts = accounts.accounts;
  const cardNames = getCreditCardNames(cards.cards);

  function getSourceAccountName(accountId: string) {
    const account = bankAccounts.find(({ id }) => id === accountId);
    return account
      ? getBankAccountName(account, bankAccounts)
      : "Account unavailable";
  }

  function getSourceCardName(cardId: string) {
    return cardNames.get(cardId) ?? "Card unavailable";
  }

  return (
    <Page>
      <MonthSelector
        date={firstDate}
        previousMonth={previousMonth}
        nextMonth={nextMonth}
        onSelect={setRequestedMonth}
      />
      <Card tone="summary">
        <Text className="font-emphasis text-title text-surface">
          {formatBrlAmount(totalInCents)}
        </Text>
        <Text className="mt-2 font-body text-caption text-light">
          {chargeCount} {chargeCount === 1 ? "charge" : "charges"}
        </Text>
      </Card>
      <MonthlyFixedCostGroup
        title="Credit card"
        totalInCents={creditCard.totalInCents}
        emptyMessage="No credit card fixed costs this month."
      >
        {creditCard.charges.map((charge, index, charges) => {
          const date = formatDateOnly(charge.scheduledDate);
          const status = creditCardRecurrenceStatusLabels[charge.status];
          const frequency = getRecurrenceFrequencyLabel(charge.frequency);
          const cardName = getSourceCardName(charge.cardId);

          return (
            <TransactionRow
              key={`${charge.recurrenceId}/${charge.scheduledDate}`}
              title={charge.description}
              detail={`${date} · ${status}\n${frequency} · ${cardName}`}
              amount={formatBrlAmount(charge.amountInCents)}
              showSeparator={index < charges.length - 1}
              icon={fixedCostIcon}
              onPress={() =>
                router.push(getCreditCardRecurrenceChargeHref(charge))
              }
            />
          );
        })}
      </MonthlyFixedCostGroup>
      <MonthlyFixedCostGroup
        title="Bank account"
        totalInCents={bank.totalInCents}
        emptyMessage="No bank account fixed costs this month."
      >
        {bank.charges.map((charge, index, charges) => {
          const date = formatDateOnly(charge.scheduledDate);
          const status = bankRecurrenceStatusLabels[charge.status];
          const frequency = getBankRecurrenceFrequencyLabel(charge.frequency);
          const accountName = getSourceAccountName(charge.accountId);

          return (
            <TransactionRow
              key={`${charge.recurrenceId}/${charge.scheduledDate}`}
              title={charge.description}
              detail={`${date} · ${status}\n${frequency} · ${accountName}`}
              amount={formatBrlAmount(charge.amountInCents)}
              showSeparator={index < charges.length - 1}
              icon={fixedCostIcon}
              onPress={() => router.push(getBankRecurrenceChargeHref(charge))}
            />
          );
        })}
      </MonthlyFixedCostGroup>
      {endedRecurrences.length > 0 && (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-emphasis text-section text-ink"
          >
            Ended recurrences
          </Text>
          <Card>
            {endedRecurrences.map((entry, index) => {
              const { recurrence } = entry;
              const terms = getCurrentSchedule(recurrence);
              const source =
                entry.method === "bank"
                  ? getSourceAccountName(entry.recurrence.accountId)
                  : getSourceCardName(entry.recurrence.cardId);
              const href =
                entry.method === "bank"
                  ? getBankRecurrenceHref(recurrence.id)
                  : getCreditCardRecurrenceHref(recurrence.id);

              return (
                <TransactionRow
                  key={`${entry.method}:${recurrence.id}`}
                  title={terms.description}
                  detail={`Ended ${formatDateOnly(recurrence.endedOn)} · ${source}`}
                  amount={formatBrlAmount(terms.amountInCents)}
                  showSeparator={index < endedRecurrences.length - 1}
                  icon={fixedCostIcon}
                  onPress={() => router.push(href)}
                />
              );
            })}
          </Card>
        </View>
      )}
    </Page>
  );
}

function MonthlyFixedCostGroup({
  title,
  totalInCents,
  emptyMessage,
  children,
}: {
  title: string;
  totalInCents: bigint;
  emptyMessage: string;
  children: ReactElement[];
}) {
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-3">
        <Text
          accessibilityRole="header"
          className="shrink font-emphasis text-section text-ink"
        >
          {title}
        </Text>
        <Text className="max-w-[45%] text-right font-emphasis text-body text-ink">
          {formatBrlAmount(totalInCents)}
        </Text>
      </View>
      <Card>
        {children.length > 0 ? (
          children
        ) : (
          <BankRecurrenceMessage>{emptyMessage}</BankRecurrenceMessage>
        )}
      </Card>
    </View>
  );
}
