import { useRouter } from "expo-router";
import type { PropsWithChildren } from "react";
import { Image, Pressable, Text } from "react-native";

import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";

export function CreditCardPage({
  children,
  title,
  backDisabled = false,
}: PropsWithChildren<{ title: string; backDisabled?: boolean }>) {
  const router = useRouter();

  return (
    <Page
      title={title}
      includeBottomInset
      navigation={
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Back to credit cards"
          disabled={backDisabled}
          onPress={() => router.dismissTo("/statement")}
          className="min-h-11 flex-row items-center gap-1 self-start active:opacity-75 disabled:opacity-50"
        >
          <Image
            accessible={false}
            source={require("../../shared/ui/assets/chevron-right.png")}
            tintColor={colors.positive}
            className="rotate-180"
          />
          <Text className="font-emphasis text-body text-positive">
            My cards
          </Text>
        </Pressable>
      }
    >
      {children}
    </Page>
  );
}
