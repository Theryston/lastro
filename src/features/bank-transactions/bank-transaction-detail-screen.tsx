import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import {
  getSignedAmountInCents,
  getTransactionTypeLabel,
} from "./bank-transaction";
import {
  BankTransactionFields,
  BankTransactionPage,
  BankTransactionSummary,
} from "./bank-transaction-panels";
import { useBankTransactions } from "./use-bank-transactions";

const transactionMessages = {
  loading: "Loading transaction…",
  failed: "Could not load the transaction.",
  ready: "This transaction could not be found.",
};

export default function BankTransactionDetailScreen() {
  const router = useRouter();
  const { transactionId } = useLocalSearchParams<{ transactionId: string }>();
  const state = useBankTransactions();
  const accounts = useBankAccounts();
  const transaction =
    state.status === "ready"
      ? state.transactions.find(({ id }) => id === transactionId)
      : undefined;
  const account =
    transaction && accounts.status === "ready"
      ? accounts.accounts.find(({ id }) => id === transaction.accountId)
      : undefined;

  function goBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  return (
    <BankTransactionPage title="Transaction details" onBack={goBack}>
      {transaction ? (
        <>
          <BankTransactionSummary
            label={getTransactionTypeLabel(transaction.direction)}
            amountInCents={getSignedAmountInCents(transaction)}
          />
          <BankTransactionFields
            transaction={transaction}
            accountName={
              account && accounts.status === "ready"
                ? getBankAccountName(account, accounts.accounts)
                : "Account unavailable"
            }
          />
          <Button
            label="Edit transaction"
            onPress={() =>
              router.push({
                pathname: "/bank-transactions/[transactionId]/edit",
                params: { transactionId: transaction.id },
              })
            }
          />
          {account && (
            <Button
              label="View account"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: "/bank-accounts/[accountId]",
                  params: {
                    accountId: account.id,
                    month: transaction.movementDate.slice(0, 7),
                  },
                })
              }
            />
          )}
        </>
      ) : (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {transactionMessages[state.status]}
        </Text>
      )}
    </BankTransactionPage>
  );
}
