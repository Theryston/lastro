import type { ReactNode } from "react";
import { Image, Text, View } from "react-native";

const headerDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function PageHeader({
  title,
  date,
  navigation,
}: {
  title: string;
  date?: Date;
  navigation?: ReactNode;
}) {
  return (
    <View className="gap-section">
      <View className="flex-row items-center justify-between gap-3">
        <View className="shrink flex-row items-center gap-1.5">
          <Image
            accessible={false}
            source={require("./assets/lastro-mark.png")}
          />
          <Text className="shrink font-strong text-brand text-ink">Lastro</Text>
        </View>
        {date && (
          <Text className="shrink text-right font-emphasis text-body text-ink">
            {headerDate.format(date)}
          </Text>
        )}
      </View>
      <View className="gap-2">
        {navigation}
        <Text
          accessibilityRole="header"
          className="font-emphasis text-title text-ink"
        >
          {title}
        </Text>
      </View>
    </View>
  );
}
