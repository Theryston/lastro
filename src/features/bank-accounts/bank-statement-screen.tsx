import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import { MonthSelector } from "../../shared/ui/month-selector";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankRecurrences } from "../bank-recurrences/use-bank-recurrences";
import { BankTransactionRow } from "../bank-transactions/bank-transaction-row";
import { useCategoryResolver } from "../categories/category-storage";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import {
  bankAccountTypeLabels,
  formatAccountBalance,
  getBankAccountName,
} from "./bank-account";
import { BankAccountPage } from "./bank-account-page";
import { BankStatementCharges } from "./bank-statement-charges";
import { getBankStatement } from "./bank-statement";
import { MonthlyCashFlow } from "./monthly-cash-flow";
import { useBankAccounts } from "./use-bank-accounts";

const statementMessages = {
  loading: "Loading bank statement…",
  failed: "Could not load the bank statement.",
  ready: "This account could not be found.",
};

export function BankStatementScreen({
  accountId,
  initialMonth,
}: {
  accountId?: string;
  initialMonth?: string;
}) {
  const router = useRouter();
  const resolveCategory = useCategoryResolver();
  const today = useLocalToday();
  const accounts = useBankAccounts();
  const history = useBankTransactions();
  const recurrences = useBankRecurrences();
  const [requestedMonth, setRequestedMonth] = useState(
    typeof initialMonth === "string" ? initialMonth : undefined,
  );
  const allAccounts =
    accounts.status === "ready" ? accounts.accounts : undefined;
  const account = allAccounts?.find(({ id }) => id === accountId);
  const statementAccounts = accountId ? account && [account] : allAccounts;
  const status =
    accounts.status !== "ready"
      ? accounts.status
      : history.status !== "ready"
        ? history.status
        : recurrences.status;
  const statement =
    statementAccounts &&
    history.status === "ready" &&
    recurrences.status === "ready"
      ? getBankStatement({
          accounts: statementAccounts,
          transactions: history.transactions,
          recurrences: recurrences.recurrences,
          skips: recurrences.skips,
          today,
          requestedMonth,
        })
      : undefined;
  const summary = statement?.summary;
  if (statement && requestedMonth && statement.month !== requestedMonth) {
    setRequestedMonth(statement.month);
  }

  return (
    <BankAccountPage date={today}>
      {statement ? (
        <>
          <MonthSelector
            date={statement.firstDate}
            previousMonth={statement.previousMonth}
            nextMonth={statement.nextMonth}
            onSelect={setRequestedMonth}
          />
          {summary && (
            <>
              <Card tone="summary">
                <Text className="font-emphasis text-body text-light">
                  Balance
                </Text>
                <Text className="mt-1 font-body text-caption text-light">
                  {account
                    ? bankAccountTypeLabels[account.type]
                    : "All accounts"}
                </Text>
                <Text className="mt-2 font-emphasis text-title text-surface">
                  {formatAccountBalance(summary.balanceInCents)}
                </Text>
                <Text className="mt-2 font-body text-caption text-light">
                  As of {formatDateOnly(summary.reportingDate)}
                </Text>
              </Card>
              <MonthlyCashFlow
                inflowsInCents={summary.inflowsInCents}
                outflowsInCents={summary.outflowsInCents}
                placement="statement"
              />
              <View className="gap-2">
                <Text
                  accessibilityRole="header"
                  className="font-emphasis text-section text-ink"
                >
                  Transactions
                </Text>
                <Card>
                  {summary.movements.length ? (
                    summary.movements.map((transaction, index, movements) => {
                      const movementAccount = allAccounts?.find(
                        ({ id }) => id === transaction.accountId,
                      );
                      const detail = [formatDateOnly(transaction.movementDate)];
                      if (!accountId && movementAccount && allAccounts) {
                        detail.push(
                          getBankAccountName(movementAccount, allAccounts),
                        );
                      }

                      return (
                        <BankTransactionRow
                          key={transaction.id}
                          transaction={transaction}
                          details={detail}
                          category={resolveCategory(transaction.category)}
                          showSeparator={index < movements.length - 1}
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
          )}
          {(!summary || statement.openCharges.length > 0) && (
            <BankStatementCharges
              title="Scheduled for this month"
              charges={statement.openCharges}
              accounts={accountId ? undefined : allAccounts}
            />
          )}
          {statement.overdueCharges.length > 0 && (
            <BankStatementCharges
              title="Pending from earlier months"
              charges={statement.overdueCharges}
              accounts={accountId ? undefined : allAccounts}
            />
          )}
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
