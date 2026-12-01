import type { PropsWithChildren, ReactNode } from "react";
import { Text, View } from "react-native";

import { BackLink } from "./back-link";
import { Card } from "./card";
import { Page } from "./page";

export function TransactionPage({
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

export function TransactionSummary({
  label,
  amountLabel,
  confirmed = false,
}: {
  label: string;
  amountLabel: string;
  confirmed?: boolean;
}) {
  const title = <Text className="font-body text-body text-light">{label}</Text>;
  const amount = (
    <Text className="font-emphasis text-title text-surface">{amountLabel}</Text>
  );

  return (
    <Card tone="summary">
      {confirmed ? (
        <View className="items-center gap-2">
          <View
            importantForAccessibility="no-hide-descendants"
            className="size-[38px] items-center justify-center rounded-full bg-lime/20"
          >
            <Text className="font-emphasis text-section text-lime">✓</Text>
          </View>
          {amount}
          {title}
        </View>
      ) : (
        <View className="gap-2">
          {title}
          {amount}
        </View>
      )}
    </Card>
  );
}

export function TransactionFields({
  rows,
}: {
  rows: readonly { label: string; value: ReactNode }[];
}) {
  return (
    <Card>
      {rows.map(({ label, value }, index) => (
        <View
          key={label}
          className={`flex-row items-start justify-between gap-3 py-2 ${index === 0 ? "" : "border-t border-line"}`}
        >
          <Text className="shrink font-body text-body text-muted">{label}</Text>
          {typeof value === "string" ? (
            <Text className="max-w-[60%] shrink text-right font-emphasis text-body text-ink">
              {value}
            </Text>
          ) : (
            <View className="max-w-[60%] shrink">{value}</View>
          )}
        </View>
      ))}
    </Card>
  );
}
