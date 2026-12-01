import type { ReactNode } from "react";
import { Image, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatDateOnly } from "../../shared/ui/local-date";
import { TransactionFields } from "../../shared/ui/transaction-panels";
import { formatCreditCardAmount } from "./credit-card";
import type { CreditCardStatement } from "./credit-card-statement";

export function CreditCardStatementSummary({
  title,
  statement,
  footer,
  showRemainingBalance = false,
}: {
  title: string;
  statement: CreditCardStatement;
  footer?: ReactNode;
  showRemainingBalance?: boolean;
}) {
  const amount = showRemainingBalance
    ? { label: "Remaining balance", cents: statement.remainingBalanceInCents }
    : { label: "Purchase total", cents: statement.totalInCents };

  return (
    <Card tone="summary" footer={footer}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <Image
            accessible={false}
            source={require("../../shared/ui/assets/statement.png")}
            tintColor={colors.lime}
            className="size-5"
          />
          <Text className="shrink font-emphasis text-body text-light">
            {title}
          </Text>
        </View>
        <CreditCardStatementBadges statement={statement} />
      </View>
      <Text className="mt-2 font-body text-body text-light">
        {amount.label}
      </Text>
      <Text className="mt-2 font-emphasis text-title text-surface">
        {formatCreditCardAmount(amount.cents)}
      </Text>
    </Card>
  );
}

export function CreditCardStatementBadges({
  statement,
}: {
  statement: CreditCardStatement;
}) {
  const cycleTone = {
    Open: "bg-lime/20 text-lime",
    Closed: "bg-surface/10 text-light",
    Overdue: "bg-negative/20 text-light",
  }[statement.status];

  return (
    <View className="shrink-0 flex-row items-center gap-1">
      <Text
        numberOfLines={1}
        className={`rounded-field px-2 py-1 font-emphasis text-caption ${cycleTone}`}
      >
        {statement.status}
      </Text>
      {statement.paymentStatus && (
        <Text
          numberOfLines={1}
          className="rounded-field bg-lime/20 px-2 py-1 font-emphasis text-caption text-lime"
        >
          {statement.paymentStatus}
        </Text>
      )}
    </View>
  );
}

export function CreditCardStatementBalance({
  statement,
}: {
  statement: CreditCardStatement;
}) {
  return (
    <TransactionFields
      rows={[
        {
          label: "Amount covered",
          value: formatCreditCardAmount(statement.paidInCents),
        },
        {
          label: "Purchase total",
          value: formatCreditCardAmount(statement.totalInCents),
        },
      ]}
    />
  );
}

export function CreditCardStatementDates({
  statement,
}: {
  statement: CreditCardStatement;
}) {
  return (
    <Card>
      <View className="flex-row">
        <View className="flex-1 gap-1 pr-3">
          <Text className="font-body text-body text-muted">Closing date</Text>
          <Text className="font-emphasis text-body text-ink">
            {formatDateOnly(statement.closingDate)}
          </Text>
        </View>
        <View className="flex-1 gap-1 border-l border-line pl-3">
          <Text className="font-body text-body text-muted">Due date</Text>
          <Text className="font-emphasis text-body text-ink">
            {formatDateOnly(statement.dueDate)}
          </Text>
        </View>
      </View>
    </Card>
  );
}

export function CreditCardStatementForecast({
  statement,
}: {
  statement: Extract<CreditCardStatement, { status: "Open" }>;
}) {
  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-emphasis text-section text-ink"
      >
        Through closing
      </Text>
      <TransactionFields
        rows={[
          {
            label: "Posted",
            value: formatCreditCardAmount(statement.totalInCents),
          },
          {
            label: "Expected",
            value: formatCreditCardAmount(statement.forecast.totalInCents),
          },
          {
            label: "Estimated closing total",
            value: formatCreditCardAmount(
              statement.forecast.estimatedClosingTotalInCents,
            ),
          },
        ]}
      />
    </View>
  );
}
