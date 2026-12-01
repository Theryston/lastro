import type { ReactNode } from "react";
import { Image, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { StatementMonthButton } from "../../shared/ui/statement-month-button";
import { TransactionFields } from "../../shared/ui/transaction-panels";
import { formatCreditCardAmount } from "./credit-card";
import type { CreditCardStatement } from "./credit-card-statement";

export function CreditCardStatementMonthSelector({
  statement,
  onSelect,
}: {
  statement: CreditCardStatement;
  onSelect: (month: string) => void;
}) {
  const { previousMonth, nextMonth } = statement;

  return (
    <View className="min-h-12 flex-row items-center justify-between rounded-card border border-line bg-surface px-1">
      <StatementMonthButton
        direction="previous"
        label="Previous statement"
        onPress={previousMonth ? () => onSelect(previousMonth) : undefined}
      />
      <Text
        accessibilityLiveRegion="polite"
        className="shrink text-center font-emphasis text-body text-ink"
      >
        {formatDateOnlyMonth(statement.closingDate)}
      </Text>
      <StatementMonthButton
        direction="next"
        label="Next statement"
        onPress={nextMonth ? () => onSelect(nextMonth) : undefined}
      />
    </View>
  );
}

export function CreditCardStatementSummary({
  title,
  statement,
  footer,
}: {
  title: string;
  statement: CreditCardStatement;
  footer?: ReactNode;
}) {
  const statusLabel = statement.status === "Open" ? "Open" : "Closed";

  return (
    <Card tone="summary" footer={footer}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="shrink flex-row items-center gap-2">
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
        <Text
          className={`rounded-field px-2 py-1 font-emphasis text-caption ${statusLabel === "Open" ? "bg-lime/20 text-lime" : "bg-surface/10 text-light"}`}
        >
          {statusLabel}
        </Text>
      </View>
      <Text className="mt-2 font-emphasis text-title text-surface">
        {formatCreditCardAmount(statement.totalInCents)}
      </Text>
    </Card>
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
