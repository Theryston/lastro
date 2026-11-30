import { useRouter } from "expo-router";
import { Image, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  formatAccountBalance,
  getAccountBalance,
  getTotalAccountBalance,
  type BankAccount,
} from "./bank-account";
import { useBankAccounts } from "./use-bank-accounts";

function BankAccountCard({ account }: { account: BankAccount }) {
  return (
    <Card>
      <Text className="font-emphasis text-body text-ink">{account.name}</Text>
      <Text className="mt-1 font-emphasis text-section text-ink">
        {formatAccountBalance(getAccountBalance(account))}
      </Text>
    </Card>
  );
}

export function BankAccountOverview() {
  const router = useRouter();
  const state = useBankAccounts();
  const accounts = state.status === "ready" ? state.accounts : [];
  const hasAccounts = accounts.length > 0;
  const balanceText = {
    loading: "Loading balance…",
    failed: "Could not load balance",
    ready: hasAccounts
      ? formatAccountBalance(getTotalAccountBalance(accounts))
      : "No balance to show",
  }[state.status];

  return (
    <>
      <Card tone="summary">
        <Text className="font-body text-body text-light">
          Total account balance
        </Text>
        <Text
          className={`mt-2 font-emphasis text-surface ${hasAccounts ? "text-title" : "text-section"}`}
        >
          {balanceText}
        </Text>
      </Card>
      <View className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="shrink font-emphasis text-section text-ink"
          >
            My accounts
          </Text>
          <Button
            label="Add"
            variant="compact"
            hitSlop={4}
            onPress={() => router.navigate("/add-account")}
            icon={
              <Image
                accessible={false}
                className="size-3"
                source={require("../../shared/ui/assets/add.png")}
                tintColor={colors.positive}
              />
            }
          />
        </View>
        {hasAccounts ? (
          <View className="flex-row flex-wrap justify-between gap-y-2">
            {accounts.map((account) => (
              <View key={account.id} className="w-[48.5%]">
                <BankAccountCard account={account} />
              </View>
            ))}
          </View>
        ) : (
          <Card>
            <Text className="font-body text-body text-muted">
              {
                {
                  loading: "Loading accounts…",
                  failed: "Could not load accounts.",
                  ready: "No accounts yet.",
                }[state.status]
              }
            </Text>
          </Card>
        )}
      </View>
    </>
  );
}
