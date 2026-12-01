import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, BackHandler, Text, View } from "react-native";

import { getLocalDateKey } from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { FieldError } from "../../shared/ui/select-field";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { getBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import { getCreditCardStatement } from "./credit-card-statement";
import {
  deleteCreditCardStatementPayment,
  getCreditCardStatementPayments,
} from "./credit-card-statement-payment";
import { EditCreditCardStatementPayment } from "./edit-credit-card-statement-payment";
import { useCreditCardPurchaseRecords } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

const paymentMessages = {
  loading: "Loading payment…",
  failed: "Could not load the payment.",
  missing: "This payment could not be found.",
};

function usePaymentDetail(paymentId: string) {
  const today = useLocalToday();
  const accounts = useBankAccounts();
  const cards = useCreditCards();
  const purchases = useCreditCardPurchaseRecords();
  const transactions = useBankTransactions();

  if (transactions.status !== "ready") return { status: transactions.status };
  const payments = getCreditCardStatementPayments(transactions.transactions);
  const payment = payments.find(({ id }) => id === paymentId);
  if (!payment) return { status: "missing" } as const;
  if (cards.status !== "ready") return { status: cards.status };
  if (purchases.status !== "ready") return { status: purchases.status };
  if (accounts.status !== "ready") return { status: accounts.status };

  const { cardId, statementMonth } = payment.statementPayment;
  const card = cards.cards.find(({ id }) => id === cardId);
  if (!card) return { status: "failed" } as const;
  const statement = getCreditCardStatement(
    card,
    getLocalDateKey(today),
    purchases.records,
    statementMonth,
    [],
    payments,
  );
  const allocation = statement.paymentAllocations.get(paymentId);
  if (!allocation) return { status: "failed" } as const;

  const account = accounts.accounts.find(({ id }) => id === payment.accountId);
  return {
    status: "ready",
    payment,
    today,
    accounts: accounts.accounts,
    transactions: transactions.transactions,
    allocation,
    statement,
    statementLabel: `${getCreditCardName(card, cards.cards)} · ${formatDateOnlyMonth(statement.closingDate)}`,
    accountName: account && getBankAccountName(account, accounts.accounts),
  } as const;
}

export default function CreditCardStatementPaymentDetailScreen() {
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();
  const router = useRouter();
  const detail = usePaymentDetail(paymentId);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const removing = useRef(false);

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
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function removePayment() {
    if (removing.current || detail.status !== "ready") return;
    removing.current = true;
    setDeleting(true);
    setDeleteError(undefined);
    try {
      const transactions = await getBankTransactionCollection();
      await deleteCreditCardStatementPayment(
        { transactions },
        detail.payment.id,
      );
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({
          pathname: "/statement/[cardId]",
          params: {
            cardId: detail.payment.statementPayment.cardId,
            month: detail.statement.month,
          },
        });
      }
    } catch (error: unknown) {
      console.error("Lastro could not delete the statement payment.", error);
      setDeleteError("Could not delete the payment. Try again.");
    } finally {
      removing.current = false;
      setDeleting(false);
    }
  }

  function confirmDeletion() {
    Alert.alert(
      "Delete this payment?",
      "The bank debit will be removed and the card's balances will be recalculated.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete payment",
          style: "destructive",
          onPress: () => void removePayment(),
        },
      ],
      { cancelable: true },
    );
  }

  const finishEditing = useCallback(() => setEditing(false), []);
  if (editing && detail.status === "ready") {
    return (
      <EditCreditCardStatementPayment
        key={detail.payment.id}
        payment={detail.payment}
        statementLabel={detail.statementLabel}
        firstDate={detail.statement.firstDate}
        accounts={detail.accounts}
        transactions={detail.transactions}
        today={detail.today}
        onDone={finishEditing}
      />
    );
  }

  return (
    <TransactionPage
      title="Payment details"
      onBack={goBack}
      backDisabled={deleting}
    >
      {deleting ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          Deleting payment…
        </Text>
      ) : detail.status === "ready" ? (
        <>
          <TransactionSummary
            label="Amount paid"
            amountLabel={formatCreditCardAmount(detail.payment.amountInCents)}
            confirmed
          />
          <TransactionFields
            rows={[
              {
                label: "Target statement",
                value: detail.statementLabel,
              },
              {
                label: "Funding account",
                value: detail.accountName ?? "Account unavailable",
              },
              {
                label: "Payment date",
                value: formatDateOnly(detail.payment.movementDate),
              },
            ]}
          />
          <View className="gap-2">
            <Text
              accessibilityRole="header"
              className="font-emphasis text-section text-ink"
            >
              Payment allocation
            </Text>
            <TransactionFields
              rows={[
                ...Array.from(detail.allocation.appliedByMonth).map(
                  ([month, amountInCents]) => ({
                    label: formatDateOnlyMonth(`${month}-01`),
                    value: formatCreditCardAmount(amountInCents),
                  }),
                ),
                {
                  label: "Unused credit",
                  value: formatCreditCardAmount(
                    detail.allocation.unusedCreditInCents,
                  ),
                },
              ]}
            />
          </View>
          <Button
            label="Edit payment"
            onPress={() => {
              setDeleteError(undefined);
              setEditing(true);
            }}
          />
          <Button
            label="View statement"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/statement/[cardId]",
                params: {
                  cardId: detail.payment.statementPayment.cardId,
                  month: detail.statement.month,
                },
              })
            }
          />
          {detail.accountName && (
            <Button
              label="View bank statement"
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: "/bank-accounts/[accountId]",
                  params: {
                    accountId: detail.payment.accountId,
                    month: detail.payment.movementDate.slice(0, 7),
                  },
                })
              }
            />
          )}
          <FieldError message={deleteError} />
          <Button
            label="Delete payment"
            variant="secondary"
            onPress={confirmDeletion}
          />
        </>
      ) : (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {paymentMessages[detail.status]}
        </Text>
      )}
    </TransactionPage>
  );
}
