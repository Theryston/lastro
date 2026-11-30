import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankTransactionsForAccounts } from "../bank-transactions/bank-movement-summary";
import { getTransactionCategoryLabel } from "../bank-transactions/bank-transaction";
import { BankTransactionRow } from "../bank-transactions/bank-transaction-row";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  getBankAccountName,
} from "./bank-account";
import { BankAccountPage } from "./bank-account-page";
import { getBankStatement } from "./bank-statement";
import { useBankAccounts } from "./use-bank-accounts";

const statementMessages = {
  loading: "Loading bank statement…",
  failed: "Could not load the bank statement.",
  ready: "This account could not be found.",
};

function MonthButton({
  direction,
  onPress,
}: {
  direction: "previous" | "next";
  onPress?: () => void;
}) {
  const previous = direction === "previous";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={previous ? "Previous month" : "Next month"}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      className="size-11 items-center justify-center active:opacity-75 disabled:opacity-35"
      onPress={onPress}
    >
      <Image
        accessible={false}
        source={require("../../shared/ui/assets/chevron-right.png")}
        tintColor={colors.positive}
        className={previous ? "rotate-180" : undefined}
      />
    </Pressable>
  );
}

function CashFlowTotals({
  inflowsInCents,
  outflowsInCents,
}: {
  inflowsInCents: number;
  outflowsInCents: number;
}) {
  return (
    <View className="flex-row rounded-card bg-deep p-control">
      <View className="flex-1 gap-1 pr-3">
        <Text className="font-body text-caption text-light">Inflows</Text>
        <Text className="font-emphasis text-body text-lime">
          {formatAccountBalance(inflowsInCents)}
        </Text>
      </View>
      <View className="flex-1 gap-1 border-l border-light/25 pl-3">
        <Text className="font-body text-caption text-light">Outflows</Text>
        <Text className="font-emphasis text-body text-surface">
          {formatAccountBalance(outflowsInCents)}
        </Text>
      </View>
    </View>
  );
}

export function BankStatementScreen({
  accountId,
  initialMonth,
}: {
  accountId?: string;
  initialMonth?: string;
}) {
  const router = useRouter();
  const today = useLocalToday();
  const accounts = useBankAccounts();
  const history = useBankTransactions();
  const [requestedMonth, setRequestedMonth] = useState(
    typeof initialMonth === "string" ? initialMonth : undefined,
  );
  const allAccounts =
    accounts.status === "ready" ? accounts.accounts : undefined;
  const account = allAccounts?.find(({ id }) => id === accountId);
  const statementAccounts = accountId ? account && [account] : allAccounts;
  const status = accounts.status === "ready" ? history.status : accounts.status;
  const statement =
    statementAccounts && history.status === "ready"
      ? getBankStatement(
          getBankTransactionsForAccounts(
            statementAccounts,
            history.transactions,
          ),
          today,
          requestedMonth,
        )
      : undefined;
  if (statement && requestedMonth && statement.month !== requestedMonth) {
    setRequestedMonth(statement.month);
  }

  return (
    <BankAccountPage
      title={
        account?.name ?? (accountId ? "Account statement" : "Bank statement")
      }
      date={today}
    >
      {statement ? (
        <>
          <View className="flex-row items-center justify-center self-center rounded-full border border-line bg-surface">
            <MonthButton
              direction="previous"
              onPress={
                statement.previousMonth
                  ? () => setRequestedMonth(statement.previousMonth)
                  : undefined
              }
            />
            <Text
              accessibilityLiveRegion="polite"
              className="min-w-28 text-center font-emphasis text-body text-ink"
            >
              {formatDateOnlyMonth(statement.firstDate)}
            </Text>
            <MonthButton
              direction="next"
              onPress={
                statement.nextMonth
                  ? () => setRequestedMonth(statement.nextMonth)
                  : undefined
              }
            />
          </View>
          <Card tone="summary">
            <Text className="font-emphasis text-body text-light">Balance</Text>
            <Text className="mt-1 font-body text-caption text-light">
              {account ? bankAccountTypeLabels[account.type] : "All accounts"}
            </Text>
            <Text className="mt-2 font-emphasis text-title text-surface">
              {formatAccountBalance(statement.balanceInCents)}
            </Text>
            <Text className="mt-2 font-body text-caption text-light">
              As of {formatDateOnly(statement.reportingDate)}
            </Text>
          </Card>
          <CashFlowTotals
            inflowsInCents={statement.inflowsInCents}
            outflowsInCents={statement.outflowsInCents}
          />
          <View className="gap-2">
            <Text
              accessibilityRole="header"
              className="font-emphasis text-section text-ink"
            >
              Transactions
            </Text>
            <Card>
              {statement.movements.length ? (
                statement.movements.map((transaction) => {
                  const movementAccount = allAccounts?.find(
                    ({ id }) => id === transaction.accountId,
                  );
                  const detail = [
                    formatDateOnly(transaction.movementDate),
                    getTransactionCategoryLabel(transaction.category),
                    !accountId && movementAccount && allAccounts
                      ? getBankAccountName(movementAccount, allAccounts)
                      : undefined,
                  ].filter(Boolean);

                  return (
                    <BankTransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      detail={detail.join(" · ")}
                      onPress={() =>
                        router.push({
                          pathname: "/bank-transactions/[transactionId]",
                          params: {
                            transactionId: transaction.id,
                            source: accountId
                              ? "account-statement"
                              : "consolidated-statement",
                            month: statement.month,
                            ...(accountId ? { accountId } : {}),
                          },
                        })
                      }
                    />
                  );
                })
              ) : (
                <Text className="font-body text-body text-muted">
                  No transactions this month.
                </Text>
              )}
            </Card>
          </View>
        </>
      ) : (
        <Card>
          <Text
            accessibilityLiveRegion="polite"
            className="font-body text-body text-muted"
          >
            {statementMessages[status]}
          </Text>
        </Card>
      )}
    </BankAccountPage>
  );
}
