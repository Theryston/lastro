import { type Href, useRouter } from "expo-router";
import type { PropsWithChildren } from "react";

import { BackLink } from "../../shared/ui/back-link";
import { Page } from "../../shared/ui/page";

export function BankAccountPage({
  children,
  title,
  backDisabled = false,
  backLink = { href: "/", label: "Overview" },
}: PropsWithChildren<{
  title: string;
  backDisabled?: boolean;
  backLink?: { href: Href; label: string };
}>) {
  const router = useRouter();

  return (
    <Page
      title={title}
      includeBottomInset
      navigation={
        <BackLink
          label={backLink.label}
          accessibilityLabel={`Back to ${backLink.label}`}
          disabled={backDisabled}
          onPress={() => router.dismissTo(backLink.href)}
        />
      }
    >
      {children}
    </Page>
  );
}
