import type { PropsWithChildren, ReactNode } from "react";
import { View } from "react-native";

type CardProps = PropsWithChildren<
  { tone?: "surface"; footer?: never } | { tone: "summary"; footer?: ReactNode }
>;

export function Card({ children, tone = "surface", footer }: CardProps) {
  if (footer) {
    return (
      <View className="overflow-hidden rounded-summary bg-forest">
        <View className="p-screen">{children}</View>
        {footer}
      </View>
    );
  }

  const appearance =
    tone === "summary"
      ? "rounded-summary bg-forest p-screen"
      : "rounded-card border border-line bg-surface p-control";

  return <View className={appearance}>{children}</View>;
}
