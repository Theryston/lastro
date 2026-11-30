import { Link, useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  type BankAccount,
} from "./bank-account";
import { getBankOverview } from "./bank-overview";
import { DailyBalanceChart } from "./daily-balance-chart";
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

function MonthlyCashFlow({
  inflowsInCents,
  outflowsInCents,
}: {
  inflowsInCents: number;
  outflowsInCents: number;
}) {
  return (
    <View className="flex-row bg-deep px-screen py-control">
      <View className="flex-1 gap-1 pr-3">
        <Text className="font-body text-caption text-light">
          This month’s inflows
        </Text>
        <Text className="font-emphasis text-body text-lime">
          {formatAccountBalance(inflowsInCents)}
        </Text>
      </View>
      <View className="flex-1 gap-1 border-l border-light/25 pl-3">
        <Text className="font-body text-caption text-light">
          This month’s outflows
        </Text>
        <Text className="font-emphasis text-body text-surface">
          {formatAccountBalance(outflowsInCents)}
        </Text>
      </View>
    </View>
  );
}

export function BankAccountOverview() {
  const router = useRouter();
  const today = useLocalToday();
  const state = useBankAccounts();
  const transactionState = useBankTransactions();
  const accounts = state.status === "ready" ? state.accounts : [];
  const hasAccounts = accounts.length > 0;
  const balanceStatus =
    state.status === "ready" ? transactionState.status : state.status;
  const overview =
    state.status === "ready" && transactionState.status === "ready"
      ? getBankOverview(accounts, transactionState.transactions, today)
      : undefined;
  const balanceStatusText =
    balanceStatus === "failed" ? "Could not load balance" : "Loading balance…";

  return (
    <>
      <Card
        tone="summary"
        footer={
          overview && (
            <MonthlyCashFlow
              inflowsInCents={overview.inflowsInCents}
              outflowsInCents={overview.outflowsInCents}
            />
          )
        }
      >
        <Text className="font-body text-body text-light">
          Total account balance
        </Text>
        <Text
          className={`mt-2 font-emphasis text-surface ${overview ? "text-title" : "text-section"}`}
        >
          {overview
            ? formatAccountBalance(overview.balanceInCents)
            : balanceStatusText}
        </Text>
        {overview && (
          <DailyBalanceChart
            key={overview.dailyBalances[0].date}
            dailyBalances={overview.dailyBalances}
          />
        )}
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
                    overview
                      ? formatAccountBalance(
                          overview.accountBalances.get(account.id) ?? 0,
                        )
                      : balanceStatusText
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
