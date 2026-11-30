import type { PropsWithChildren, ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PageHeader } from "./page-header";

export function Page({
  children,
  title,
  includeBottomInset = false,
  navigation,
}: PropsWithChildren<{
  title: string;
  includeBottomInset?: boolean;
  navigation?: ReactNode;
}>) {
  const edges = includeBottomInset
    ? (["top", "left", "right", "bottom"] as const)
    : (["top", "left", "right"] as const);

  return (
    <View className="flex-1 bg-paper">
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled">
          <View className="gap-4 px-screen pb-section pt-screen">
            <PageHeader
              title={title}
              date={new Date()}
              navigation={navigation}
            />
            {children}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
