import { useLocalSearchParams } from "expo-router";
import { Text } from "react-native";

import { Card } from "../../shared/ui/card";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  getAccountBalance,
} from "./bank-account";
import { BankAccountPage } from "./bank-account-page";
import { useBankAccounts } from "./use-bank-accounts";

const accountMessages = {
  loading: "Loading account…",
  failed: "Could not load the account.",
  ready: "This account could not be found.",
};

export default function BankAccountDetailScreen() {
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const state = useBankAccounts();
  const account =
    state.status === "ready"
      ? state.accounts.find((account) => account.id === accountId)
      : undefined;

  if (!account) {
    return (
      <BankAccountPage title="Account details">
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {accountMessages[state.status]}
        </Text>
      </BankAccountPage>
    );
  }

  return (
    <BankAccountPage title={account.name}>
      <Card tone="summary">
        <Text className="font-body text-body text-light">
          {bankAccountTypeLabels[account.type]}
        </Text>
        <Text className="mt-2 font-emphasis text-title text-surface">
          {formatAccountBalance(getAccountBalance(account))}
        </Text>
      </Card>
    </BankAccountPage>
  );
}
