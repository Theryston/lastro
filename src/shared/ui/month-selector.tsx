import { Image, Pressable, Text, View } from "react-native";

import colors from "./colors.json";
import { formatDateOnlyMonth } from "./local-date";

export function MonthSelector({
  date,
  previousMonth,
  nextMonth,
  onSelect,
  unit = "month",
}: {
  date: string;
  previousMonth?: string;
  nextMonth?: string;
  onSelect: (month: string) => void;
  unit?: "month" | "statement";
}) {
  return (
    <View className="flex-row items-center gap-1 self-center">
      <MonthSelectorButton
        direction="previous"
        label={`Previous ${unit}`}
        onPress={previousMonth ? () => onSelect(previousMonth) : undefined}
      />
      <Text
        accessibilityLiveRegion="polite"
        className="shrink text-center font-emphasis text-caption text-muted"
      >
        {formatDateOnlyMonth(date)}
      </Text>
      <MonthSelectorButton
        direction="next"
        label={`Next ${unit}`}
        onPress={nextMonth ? () => onSelect(nextMonth) : undefined}
      />
    </View>
  );
}

function MonthSelectorButton({
  direction,
  label,
  onPress,
}: {
  direction: "previous" | "next";
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      className="size-11 items-center justify-center active:opacity-75 disabled:opacity-35"
      onPress={onPress}
    >
      <Image
        accessible={false}
        source={require("./assets/chevron-right.png")}
        tintColor={colors.positive}
        className={direction === "previous" ? "rotate-180" : undefined}
      />
    </Pressable>
  );
}
