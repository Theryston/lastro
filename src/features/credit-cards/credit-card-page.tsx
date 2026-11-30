import { useRouter } from "expo-router";
import type { PropsWithChildren } from "react";

import { BackLink } from "../../shared/ui/back-link";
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
        <BackLink
          label="My cards"
          accessibilityLabel="Back to credit cards"
          disabled={backDisabled}
          onPress={() => router.dismissTo("/statement")}
        />
      }
    >
      {children}
    </Page>
  );
}
