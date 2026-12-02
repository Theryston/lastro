import { Link, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { CategoryIcon } from "../categories/category-icon";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  getBankAccountName,
  type BankAccount,
} from "./bank-account";
import { getBankOverview } from "./bank-overview";
import { DailyBalanceChart } from "./daily-balance-chart";
import { MonthlyCashFlow } from "./monthly-cash-flow";
import { useBankAccounts } from "./use-bank-accounts";

function BankAccountCard({
  account,
  name,
  balance,
}: {
  account: BankAccount;
  name: string;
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
        accessibilityLabel={
          name === account.name
            ? `${name}, ${bankAccountTypeLabels[account.type]}`
            : name
        }
        accessibilityValue={{ text: balance }}
        className="active:opacity-75"
      >
        <Card>
          <View className="gap-2.5">
            <View className="min-h-9 flex-row items-center gap-1">
              <View className="size-6 items-center justify-center rounded-lg bg-mint">
                <CategoryIcon icon="wallet" size={16} />
              </View>
              <Text className="min-w-0 flex-1 font-emphasis text-body text-ink">
                {name}
              </Text>
              <Image
                accessible={false}
                source={require("../../shared/ui/assets/chevron-right.png")}
                tintColor={colors.muted}
              />
            </View>
            <View className="gap-0.5 rounded-field bg-paper px-2.5 py-1.5">
              <Text className="font-body text-caption text-muted">Balance</Text>
              <Text className="font-strong text-[18px] leading-[24px] text-forest">
                {balance}
              </Text>
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

export function BankAccountOverview({
  afterSummary,
}: {
  afterSummary: ReactNode;
}) {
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
              placement="summary-footer"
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
      {afterSummary}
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
                  name={getBankAccountName(account, accounts)}
                  balance={
                    overview
                      ? formatAccountBalance(
                          overview.accountBalances.get(account.id) ?? 0n,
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
