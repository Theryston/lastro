import { useLocalSearchParams, useRouter } from "expo-router";
import { Text, View } from "react-native";

import { getLocalDateKey } from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import { getCreditCardStatement } from "./credit-card-statement";
import { getCreditCardStatementPayments } from "./credit-card-statement-payment";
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
    allocation,
    statement,
    cardName: getCreditCardName(card, cards.cards),
    accountName: account && getBankAccountName(account, accounts.accounts),
  } as const;
}

export default function CreditCardStatementPaymentDetailScreen() {
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();
  const router = useRouter();
  const detail = usePaymentDetail(paymentId);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <TransactionPage title="Payment details" onBack={goBack}>
      {detail.status === "ready" ? (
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
                value: `${detail.cardName} · ${formatDateOnlyMonth(detail.statement.closingDate)}`,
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
