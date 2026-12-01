import { type Href, useRouter } from "expo-router";
import type { PropsWithChildren, ReactNode } from "react";

import { BackLink } from "../../shared/ui/back-link";
import { Page } from "../../shared/ui/page";

export function CreditCardPage({
  children,
  navigation,
  backDisabled = false,
  backLink = {
    href: "/statement",
    label: "My cards",
    accessibilityLabel: "Back to credit cards",
  },
}: PropsWithChildren<{
  navigation?: ReactNode;
  backDisabled?: boolean;
  backLink?: { href: Href; label: string; accessibilityLabel: string };
}>) {
  const router = useRouter();

  return (
    <Page
      includeBottomInset
      navigation={
        navigation ?? (
          <BackLink
            label={backLink.label}
            accessibilityLabel={backLink.accessibilityLabel}
            disabled={backDisabled}
            onPress={() => router.dismissTo(backLink.href)}
          />
        )
      }
    >
      {children}
    </Page>
  );
}
