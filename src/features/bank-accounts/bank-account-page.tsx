import { type Href, useRouter } from "expo-router";
import type { PropsWithChildren, ReactNode } from "react";

import { BackLink } from "../../shared/ui/back-link";
import { Page } from "../../shared/ui/page";

export function BankAccountPage({
  children,
  navigation,
  backDisabled = false,
  backLink = { href: "/", label: "Overview" },
}: PropsWithChildren<{
  navigation?: ReactNode;
  backDisabled?: boolean;
  backLink?: { href: Href; label: string };
}>) {
  const router = useRouter();

  return (
    <Page
      includeBottomInset
      navigation={
        navigation ?? (
          <BackLink
            label={backLink.label}
            accessibilityLabel={`Back to ${backLink.label}`}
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
