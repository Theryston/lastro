import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, BackHandler, Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { getBankRecurrenceCollection } from "../bank-recurrences/bank-recurrence-collection";
import { undoBankRecurrenceConfirmation } from "../bank-recurrences/bank-recurrence-confirmation";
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
  const [removalStatus, setRemovalStatus] = useState<
    "idle" | "deleting" | "undoing" | "failed"
  >("idle");
  const removing = useRef(false);
  const isRemoving =
    removalStatus === "deleting" || removalStatus === "undoing";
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
        () => removing.current,
      );
      return () => subscription.remove();
    }, []),
  );

  function goBack() {
    if (removing.current) return;

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  function returnAfterRemoval(transaction: BankTransaction) {
    if (
      transaction.recurrenceCharge &&
      (!source || source === "recurrence-charge")
    ) {
      if (source === "recurrence-charge" && router.canGoBack()) {
        router.back();
      } else {
        router.replace(
          getBankRecurrenceChargeHref(transaction.recurrenceCharge),
        );
      }
      return;
    }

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

  async function removeTransaction(transaction: BankTransaction) {
    if (removing.current) return;

    removing.current = true;
    const isRecurring = Boolean(transaction.recurrenceCharge);
    setRemovalStatus(isRecurring ? "undoing" : "deleting");
    try {
      const transactions = await getBankTransactionCollection();
      if (isRecurring) {
        const recurrences = await getBankRecurrenceCollection();
        await undoBankRecurrenceConfirmation(
          recurrences,
          transactions,
          transaction.id,
        );
      } else {
        await deleteBankTransaction(transactions, transaction.id);
      }
    } catch (error: unknown) {
      console.error("Lastro could not remove the bank transaction.", error);
      removing.current = false;
      setRemovalStatus("failed");
      return;
    }

    returnAfterRemoval(transaction);
  }

  function confirmRemoval(transaction: BankTransaction) {
    const isRecurring = Boolean(transaction.recurrenceCharge);

    Alert.alert(
      isRecurring ? "Undo confirmation?" : "Delete transaction?",
      isRecurring
        ? "This debit will be removed from your bank statements."
        : "This transaction will be permanently removed from your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isRecurring ? "Undo confirmation" : "Delete",
          style: "destructive",
          onPress: () => void removeTransaction(transaction),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <BankTransactionPage
      title="Transaction details"
      onBack={goBack}
      backDisabled={isRemoving}
    >
      {isRemoving ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {removalStatus === "undoing"
            ? "Undoing confirmation…"
            : "Deleting transaction…"}
        </Text>
      ) : transaction ? (
        <>
          <BankTransactionSummary
            label={
              transaction.statementPayment
                ? "Statement payment"
                : linkedCharge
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
          {!transaction.statementPayment && (
            <Button
              label={
                linkedCharge ? "Edit actual debit date" : "Edit transaction"
              }
              onPress={() =>
                router.push({
                  pathname: "/bank-transactions/[transactionId]/edit",
                  params: { transactionId: transaction.id },
                })
              }
            />
          )}
          {linkedCharge && (
            <Button
              label="View charge"
              variant="secondary"
              onPress={() =>
                router.navigate(getBankRecurrenceChargeHref(linkedCharge))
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
          {removalStatus === "failed" && (
            <Text
              accessibilityRole="alert"
              className="font-body text-body text-negative"
            >
              {linkedCharge
                ? "Could not undo confirmation. Try again."
                : "Could not delete the transaction. Try again."}
            </Text>
          )}
          {!transaction.statementPayment && (
            <Button
              label={linkedCharge ? "Undo confirmation" : "Delete transaction"}
              variant="secondary"
              onPress={() => confirmRemoval(transaction)}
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
