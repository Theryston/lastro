import { Link } from "expo-router";
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";

import colors from "./colors.json";

export function PageHeader({ navigation }: { navigation?: ReactNode }) {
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
        <Link href="/backup" push asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Backup & Restore"
            className="size-11 items-center justify-center rounded-field active:opacity-75"
          >
            <Image
              accessible={false}
              source={require("./assets/settings.png")}
              tintColor={colors.ink}
            />
          </Pressable>
        </Link>
      )}
    </View>
  );
}
