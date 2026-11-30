import type { PropsWithChildren } from "react";
import { View } from "react-native";

type CardProps = PropsWithChildren<{ tone?: "surface" | "summary" }>;

export function Card({ children, tone = "surface" }: CardProps) {
  const appearance =
    tone === "summary"
      ? "rounded-summary bg-forest p-screen"
      : "rounded-card border border-line bg-surface p-control";

  return <View className={appearance}>{children}</View>;
}
