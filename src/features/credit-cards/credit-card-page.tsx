import { type Href, useRouter } from "expo-router";
import type { PropsWithChildren } from "react";

import { BackLink } from "../../shared/ui/back-link";
import { Page } from "../../shared/ui/page";

export function CreditCardPage({
  children,
  title,
  backDisabled = false,
  backLink = {
    href: "/statement",
    label: "My cards",
    accessibilityLabel: "Back to credit cards",
  },
}: PropsWithChildren<{
  title: string;
  backDisabled?: boolean;
  backLink?: { href: Href; label: string; accessibilityLabel: string };
}>) {
  const router = useRouter();

  return (
    <Page
      title={title}
      includeBottomInset
      navigation={
        <BackLink
          label={backLink.label}
          accessibilityLabel={backLink.accessibilityLabel}
          disabled={backDisabled}
          onPress={() => router.dismissTo(backLink.href)}
        />
      }
    >
      {children}
    </Page>
  );
}
