import { Link, useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  getAccountBalance,
  getTotalAccountBalance,
  type BankAccount,
} from "./bank-account";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { useBankAccounts } from "./use-bank-accounts";

function BankAccountCard({
  account,
  balance,
}: {
  account: BankAccount;
  balance: string;
}) {
  return (
    <Link
      href={{
        pathname: "/bank-accounts/[accountId]",
        params: { accountId: account.id },
      }}
      push
      asChild
    >
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${account.name}, ${bankAccountTypeLabels[account.type]}`}
        accessibilityValue={{ text: balance }}
        className="active:opacity-75"
      >
        <Card>
          <View className="flex-row items-center justify-between gap-2">
            <Text className="shrink font-emphasis text-body text-ink">
              {account.name}
            </Text>
            <Image
              accessible={false}
              source={require("../../shared/ui/assets/chevron-right.png")}
              tintColor={colors.positive}
            />
          </View>
          <Text className="mt-1 font-emphasis text-section text-ink">
            {balance}
          </Text>
        </Card>
      </Pressable>
    </Link>
  );
}

export function BankAccountOverview() {
  const router = useRouter();
  const state = useBankAccounts();
  const transactionState = useBankTransactions();
  const accounts = state.status === "ready" ? state.accounts : [];
  const hasAccounts = accounts.length > 0;
  const balanceStatus =
    state.status === "ready" ? transactionState.status : state.status;
  const balanceText = {
    loading: "Loading balance…",
    failed: "Could not load balance",
    ready:
      hasAccounts && transactionState.status === "ready"
        ? formatAccountBalance(
            getTotalAccountBalance(accounts, transactionState.transactions),
          )
        : "No balance to show",
  }[balanceStatus];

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
                <BankAccountCard
                  account={account}
                  balance={
                    transactionState.status === "ready"
                      ? formatAccountBalance(
                          getAccountBalance(
                            account,
                            transactionState.transactions,
                          ),
                        )
                      : balanceText
                  }
                />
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
