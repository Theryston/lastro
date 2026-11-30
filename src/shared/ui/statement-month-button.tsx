import { Image, Pressable } from "react-native";

import colors from "./colors.json";

export function StatementMonthButton({
  direction,
  label,
  tone,
  onPress,
}: {
  direction: "previous" | "next";
  label: string;
  tone?: "summary";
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
        tintColor={tone === "summary" ? colors.light : colors.positive}
        className={direction === "previous" ? "rotate-180" : undefined}
      />
    </Pressable>
  );
}
