import type { PropsWithChildren, ReactNode } from "react";
import { Image, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatLocalDate } from "../../shared/ui/local-date";
import { formatCreditCardAmount } from "./credit-card";
import type { CreditCardStatement } from "./credit-card-statement";

export function CreditCardStatementSummary({
  title,
  statement,
  footer,
  children,
}: PropsWithChildren<{
  title: string;
  statement: CreditCardStatement;
  footer?: ReactNode;
}>) {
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
          className={`rounded-field px-2 py-1 font-emphasis text-caption ${statement.status === "Open" ? "bg-lime/20 text-lime" : "bg-surface/10 text-light"}`}
        >
          {statement.status}
        </Text>
      </View>
      <Text className="mt-2 font-emphasis text-title text-surface">
        {formatCreditCardAmount(statement.totalInCents)}
      </Text>
      {children}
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
            {formatLocalDate(statement.closingDate)}
          </Text>
        </View>
        <View className="flex-1 gap-1 border-l border-line pl-3">
          <Text className="font-body text-body text-muted">Due date</Text>
          <Text className="font-emphasis text-body text-ink">
            {formatLocalDate(statement.dueDate)}
          </Text>
        </View>
      </View>
    </Card>
  );
}
