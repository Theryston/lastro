import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, BackHandler, Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { getBankRecurrenceChargeHref } from "../bank-recurrences/bank-recurrence-routes";
import {
  getSignedAmountInCents,
  getTransactionTypeLabel,
  type BankTransaction,
} from "./bank-transaction";
import { getBankTransactionCollection } from "./bank-transaction-collection";
import {
  BankTransactionFields,
  BankTransactionPage,
  BankTransactionSummary,
} from "./bank-transaction-panels";
import { deleteBankTransaction } from "./delete-bank-transaction";
import { useBankTransactions } from "./use-bank-transactions";

const transactionMessages = {
  loading: "Loading transaction…",
  failed: "Could not load the transaction.",
  ready: "This transaction could not be found.",
};

export default function BankTransactionDetailScreen() {
  const router = useRouter();
  const { transactionId, source, accountId, month } = useLocalSearchParams<{
    transactionId: string;
    source?: string;
    accountId?: string;
    month?: string;
  }>();
  const [deleteStatus, setDeleteStatus] = useState<
    "idle" | "deleting" | "failed"
  >("idle");
  const deleting = useRef(false);
  const state = useBankTransactions();
  const accounts = useBankAccounts();
  const transaction =
    state.status === "ready"
      ? state.transactions.find(({ id }) => id === transactionId)
      : undefined;
  const linkedCharge = transaction?.recurrenceCharge;
  const account =
    transaction && accounts.status === "ready"
      ? accounts.accounts.find(({ id }) => id === transaction.accountId)
      : undefined;

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => deleting.current,
      );
      return () => subscription.remove();
    }, []),
  );

  function goBack() {
    if (deleting.current) return;

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  function returnAfterDeletion(transaction: BankTransaction) {
    if (
      (source === "account-statement" ||
        source === "consolidated-statement" ||
        source === "overview") &&
      router.canGoBack()
    ) {
      router.back();
      return;
    }

    if (source === "overview") {
      router.replace("/");
      return;
    }

    if (source === "consolidated-statement") {
      router.replace({ pathname: "/bank-statement", params: { month } });
      return;
    }

    const accountStatement = {
      pathname: "/bank-accounts/[accountId]",
      params: {
        accountId:
          source === "account-statement"
            ? (accountId ?? transaction.accountId)
            : transaction.accountId,
        month:
          source === "account-statement"
            ? month
            : transaction.movementDate.slice(0, 7),
      },
    } as const;

    if (source === "confirmation" && router.canDismiss()) {
      router.dismissAll();
      router.push(accountStatement);
    } else {
      router.replace(accountStatement);
    }
  }

  async function deleteTransaction(transaction: BankTransaction) {
    if (deleting.current) return;

    deleting.current = true;
    setDeleteStatus("deleting");
    try {
      const transactions = await getBankTransactionCollection();
      await deleteBankTransaction(transactions, transaction.id);
    } catch (error: unknown) {
      console.error("Lastro could not delete the bank transaction.", error);
      deleting.current = false;
      setDeleteStatus("failed");
      return;
    }

    returnAfterDeletion(transaction);
  }

  function confirmDeletion(transaction: BankTransaction) {
    Alert.alert(
      "Delete transaction?",
      "This transaction will be permanently removed from your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void deleteTransaction(transaction),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <BankTransactionPage
      title="Transaction details"
      onBack={goBack}
      backDisabled={deleteStatus === "deleting"}
    >
      {deleteStatus === "deleting" ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          Deleting transaction…
        </Text>
      ) : transaction ? (
        <>
          <BankTransactionSummary
            label={
              linkedCharge
                ? "Recurring debit"
                : getTransactionTypeLabel(transaction.direction)
            }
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
          {linkedCharge ? (
            <Button
              label="View charge"
              onPress={() =>
                router.navigate(getBankRecurrenceChargeHref(linkedCharge))
              }
            />
          ) : (
            <Button
              label="Edit transaction"
              onPress={() =>
                router.push({
                  pathname: "/bank-transactions/[transactionId]/edit",
                  params: { transactionId: transaction.id },
                })
              }
            />
          )}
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
          {deleteStatus === "failed" && (
            <Text
              accessibilityRole="alert"
              className="font-body text-body text-negative"
            >
              Could not delete the transaction. Try again.
            </Text>
          )}
          {!linkedCharge && (
            <Button
              label="Delete transaction"
              variant="secondary"
              onPress={() => confirmDeletion(transaction)}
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
