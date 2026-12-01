import type { ReactNode } from "react";
import { Image, Text, View } from "react-native";

import { formatLocalDate } from "./local-date";

export function PageHeader({
  date,
  navigation,
}: {
  date?: Date;
  navigation?: ReactNode;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="shrink flex-row items-center gap-1.5">
        <Image
          accessible={false}
          source={require("./assets/lastro-mark.png")}
        />
        <Text className="shrink font-strong text-brand text-ink">Lastro</Text>
      </View>
      {navigation ? (
        <View className="gap-2">{navigation}</View>
      ) : (
        date && (
          <Text className="shrink text-right font-emphasis text-body text-ink">
            {formatLocalDate(date)}
          </Text>
        )
      )}
    </View>
  );
}
