import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";

import colors from "./colors.json";

export const transactionIconColors = {
  neutral: colors.muted,
  positive: colors.positive,
  negative: colors.negative,
};

type TransactionRowProps = {
  title: string;
  detail: string;
  amount: string;
  icon: ReactNode;
  showSeparator: boolean;
  tone: keyof typeof transactionIconColors;
  onPress?: () => void;
};

export function TransactionRow({
  title,
  detail,
  amount,
  icon,
  showSeparator,
  tone,
  onPress,
}: TransactionRowProps) {
  const iconBackground = {
    neutral: "bg-paper",
    positive: "bg-mint",
    negative: "bg-rose",
  }[tone];
  const amountColor = tone === "positive" ? "text-positive" : "text-ink";
  const content = (
    <>
      <View
        importantForAccessibility="no-hide-descendants"
        className={`size-[38px] items-center justify-center rounded-field ${iconBackground}`}
      >
        {icon}
      </View>
      <View
        className={`flex-1 flex-row items-center gap-2 py-2.5 ${showSeparator ? "border-b border-line" : ""}`}
      >
        <View className="flex-1 gap-0.5">
          <Text className="font-emphasis text-body text-ink">{title}</Text>
          <Text className="font-body text-caption text-muted">{detail}</Text>
        </View>
        <Text
          className={`max-w-[45%] text-right font-emphasis text-body ${amountColor}`}
        >
          {amount}
        </Text>
        {onPress && (
          <Image
            accessible={false}
            source={require("./assets/chevron-right.png")}
          />
        )}
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        className="min-h-12 flex-row items-center gap-3 active:opacity-75"
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View className="min-h-12 flex-row items-center gap-3">{content}</View>
  );
}
