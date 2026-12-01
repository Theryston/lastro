import type { PropsWithChildren, ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import colors from "./colors.json";
import { PageHeader } from "./page-header";

export function Page({
  children,
  title,
  date = new Date(),
  includeBottomInset = false,
  navigation,
}: PropsWithChildren<{
  title: string;
  date?: Date;
  includeBottomInset?: boolean;
  navigation?: ReactNode;
}>) {
  const edges = includeBottomInset
    ? (["top", "left", "right", "bottom"] as const)
    : (["top", "left", "right"] as const);

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: colors.paper }}
    >
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled">
          <View className="gap-4 px-screen pb-section pt-screen">
            <PageHeader title={title} date={date} navigation={navigation} />
            {children}
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
