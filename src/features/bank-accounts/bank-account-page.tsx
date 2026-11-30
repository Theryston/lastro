import { useRouter } from "expo-router";
import type { PropsWithChildren } from "react";

import { BackLink } from "../../shared/ui/back-link";
import { Page } from "../../shared/ui/page";

export function BankAccountPage({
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
          label="Overview"
          accessibilityLabel="Back to Overview"
          disabled={backDisabled}
          onPress={() => router.dismissTo("/")}
        />
      }
    >
      {children}
    </Page>
  );
}
