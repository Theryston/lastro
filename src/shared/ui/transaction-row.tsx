import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";

type TransactionRowProps = {
  title: string;
  detail: string;
  amount: string;
  icon: ReactNode;
  showSeparator: boolean;
  tone?: "neutral" | "positive" | "negative";
  onPress?: () => void;
};

export function TransactionRow({
  title,
  detail,
  amount,
  icon,
  showSeparator,
  tone = "neutral",
  onPress,
}: TransactionRowProps) {
  const iconBackground = tone === "negative" ? "bg-rose" : "bg-mint";
  const amountColor = {
    neutral: "text-ink",
    positive: "text-positive",
    negative: "text-negative",
  }[tone];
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
