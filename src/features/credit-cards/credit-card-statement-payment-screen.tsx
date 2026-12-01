import { randomUUID } from "expo-crypto";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Pressable, Text, View } from "react-native";

import {
  formatLocalDateInput,
  getLocalDateKey,
  parseLocalDateInput,
} from "../../shared/finance/local-date";
import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import { BackLink } from "../../shared/ui/back-link";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionDateField } from "../../shared/ui/transaction-form-fields";
import {
  TransactionFields,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import {
  formatAccountBalance,
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { getBankOverview } from "../bank-accounts/bank-overview";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import { formatCreditCardAmount } from "./credit-card";
import { CreditCardStatementBadges } from "./credit-card-statement-panels";
import {
  getCreditCardStatementPaymentStorage,
  getRemainingBalanceAfterPayment,
  getStatementPaymentDateError,
  saveCreditCardStatementPayment,
  StatementPaymentInputError,
  type CreditCardStatementPaymentInput,
} from "./credit-card-statement-payment";
import { getCreditCardStatement } from "./credit-card-statement";
import {
  creditCardStatementMessages,
  useCreditCardStatement,
} from "./use-credit-card-statement";

type StatementState = Extract<
  ReturnType<typeof useCreditCardStatement>,
  { status: "ready" }
>;
type PaymentReview = {
  payment: CreditCardStatementPaymentInput;
  accountName: string;
  remainingInCents: bigint;
  bankBalanceInCents: bigint;
};

function StatementPaymentForm({
  cardId,
  state,
  accounts,
  returnToStatement,
}: {
  cardId: string;
  state: StatementState;
  accounts: readonly BankAccount[];
  returnToStatement: () => void;
}) {
  const router = useRouter();
  const { statement, cardName, today, bankTransactions } = state;
  const [id] = useState(randomUUID);
  const [amountMode, setAmountMode] = useState<"full" | "custom">("full");
  const [customAmount, setCustomAmount] = useState("");
  const [editedDate, setEditedDate] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const [accountId, setAccountId] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; account?: string }>(
    {},
  );
  const [review, setReview] = useState<PaymentReview>();
  const [receipt, setReceipt] = useState<PaymentReview>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const savingRef = useRef(false);
  const todayKey = getLocalDateKey(today);
  const date = editedDate ?? formatLocalDateInput(todayKey);
  const statementLabel = `${cardName} · ${formatDateOnlyMonth(statement.closingDate)}`;
  const selectedAccount = getSelectedAccount(accounts, accountId);
  const previewAmount =
    amountMode === "full"
      ? Number(statement.remainingBalanceInCents)
      : parsePositiveBrlAmountInCents(customAmount);
  const currentBalance = selectedAccount
    ? (getBankOverview(accounts, bankTransactions, today).accountBalances.get(
        selectedAccount.id,
      ) ?? 0n)
    : undefined;
  const newBalance =
    currentBalance !== undefined &&
    previewAmount &&
    Number.isSafeInteger(previewAmount)
      ? currentBalance - BigInt(previewAmount)
      : undefined;

  const goBack = useCallback(() => {
    if (savingRef.current) return;
    if (review) {
      setReview(undefined);
      setSaveError(undefined);
    } else {
      Keyboard.dismiss();
      returnToStatement();
    }
  }, [review, returnToStatement]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          goBack();
          return true;
        },
      );
      return () => subscription.remove();
    }, [goBack]),
  );

  function addFundingAccount() {
    Keyboard.dismiss();
    router.push({
      pathname: "/add-account",
      params: { returnTo: "statement-payment", cardId, month: statement.month },
    });
  }

  function reviewPayment() {
    const movementDate = parseLocalDateInput(date);
    const dateError = getStatementPaymentDateError(
      movementDate,
      statement.firstDate,
      todayKey,
    );
    setDateError(dateError);
    if (!movementDate || dateError) return;

    const { card, purchaseRecords, payments } = state;
    const statementOnPaymentDate =
      movementDate === todayKey
        ? statement
        : getCreditCardStatement(
            card,
            movementDate,
            purchaseRecords,
            statement.month,
            [],
            payments,
          );
    const amountError =
      !previewAmount || !Number.isSafeInteger(previewAmount)
        ? "Enter a valid amount greater than zero."
        : statementOnPaymentDate.month !== statement.month ||
            BigInt(previewAmount) >
              statementOnPaymentDate.remainingBalanceInCents
          ? "Enter an amount up to the remaining balance on the payment date."
          : undefined;
    const accountError = selectedAccount
      ? undefined
      : accounts.length === 0
        ? "Add a bank account before recording a payment."
        : "Select the bank account you paid from.";
    setErrors({ amount: amountError, account: accountError });
    if (
      amountError ||
      accountError ||
      !previewAmount ||
      !selectedAccount ||
      newBalance === undefined
    )
      return;

    const payment = {
      id,
      cardId,
      statementMonth: statement.month,
      accountId: selectedAccount.id,
      movementDate,
      amountInCents: previewAmount,
    };
    Keyboard.dismiss();
    setReview({
      payment,
      accountName: getBankAccountName(selectedAccount, accounts),
      remainingInCents: getRemainingBalanceAfterPayment(
        card,
        todayKey,
        purchaseRecords,
        payments,
        payment,
      ),
      bankBalanceInCents: newBalance,
    });
  }

  async function confirmPayment(review: PaymentReview) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      const storage = await getCreditCardStatementPaymentStorage();
      await saveCreditCardStatementPayment(storage, review.payment);
      setReview(undefined);
      setReceipt(review);
    } catch (error: unknown) {
      if (error instanceof StatementPaymentInputError) {
        setSaveError(error.message);
      } else {
        console.error("Lastro could not record the statement payment.", error);
        setSaveError("Could not record the payment. Try again.");
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const navigation = (
    <BackLink
      label={review ? "Back to payment" : "Back to statement"}
      accessibilityLabel={review ? "Back to payment" : "Back to statement"}
      disabled={saving}
      onPress={goBack}
    />
  );

  if (review || receipt) {
    const result = receipt ?? review;
    if (!result) return null;
    const { payment, accountName, remainingInCents, bankBalanceInCents } =
      result;
    return (
      <Page
        title={receipt ? "Payment recorded" : "Review payment"}
        date={today}
        includeBottomInset
        navigation={navigation}
      >
        <TransactionSummary
          label={receipt ? "Payment recorded" : "Payment amount"}
          amountLabel={formatCreditCardAmount(payment.amountInCents)}
          confirmed={Boolean(receipt)}
        />
        <TransactionFields
          rows={[
            { label: "Statement", value: statementLabel },
            { label: "Funding account", value: accountName },
            {
              label: "Payment date",
              value: formatDateOnly(payment.movementDate),
            },
            {
              label: "Remaining after payment",
              value: formatCreditCardAmount(remainingInCents),
            },
            {
              label: "Bank balance after payment",
              value: formatAccountBalance(bankBalanceInCents),
            },
          ]}
        />
        {receipt ? (
          <>
            <Button label="View statement" onPress={returnToStatement} />
            <Button
              label="View bank statement"
              variant="secondary"
              onPress={() =>
                router.replace({
                  pathname: "/bank-accounts/[accountId]",
                  params: {
                    accountId: payment.accountId,
                    month: payment.movementDate.slice(0, 7),
                  },
                })
              }
            />
          </>
        ) : (
          <>
            <FieldError message={saveError} />
            <Button
              label={saving ? "Recording payment…" : "Confirm payment"}
              disabled={saving}
              onPress={() => void confirmPayment(result)}
            />
          </>
        )}
      </Page>
    );
  }

  return (
    <Page
      title={statement.status === "Open" ? "Pay early" : "Pay statement"}
      date={today}
      includeBottomInset
      navigation={navigation}
    >
      <Card tone="summary">
        <View className="flex-row items-start justify-between gap-2">
          <Text className="shrink font-emphasis text-body text-light">
            {statementLabel}
          </Text>
          <CreditCardStatementBadges statement={statement} />
        </View>
        <Text className="mt-2 font-body text-body text-light">
          Remaining balance
        </Text>
        <Text className="font-emphasis text-title text-surface">
          {formatCreditCardAmount(statement.remainingBalanceInCents)}
        </Text>
      </Card>
      <Card>
        <View className="gap-3">
          <View className="flex-row rounded-field border border-line bg-paper p-1">
            {(["full", "custom"] as const).map((mode) => {
              const selected = mode === amountMode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  className={`min-h-10 flex-1 items-center justify-center rounded-field px-2 py-1 active:opacity-75 ${selected ? "bg-mint" : ""}`}
                  onPress={() => {
                    setAmountMode(mode);
                    setErrors((previous) => ({
                      ...previous,
                      amount: undefined,
                    }));
                  }}
                >
                  <Text className="text-center font-emphasis text-body text-forest">
                    {mode === "full" ? "Full balance" : "Custom amount"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {amountMode === "custom" && (
            <TextField
              label="Payment amount (R$)"
              placeholder="0,00"
              keyboardType="decimal-pad"
              value={customAmount}
              onChangeText={(value) => {
                setCustomAmount(value);
                setErrors((previous) => ({ ...previous, amount: undefined }));
              }}
            />
          )}
          <FieldError message={errors.amount} />
          {accounts.length === 0 ? (
            <View className="gap-1.5">
              <Text className="font-strong text-caption text-ink">
                Funding account
              </Text>
              <Text className="font-body text-body text-muted">
                Add a bank account before recording a payment.
              </Text>
              <Button
                label="Add account"
                variant="secondary"
                onPress={addFundingAccount}
              />
            </View>
          ) : (
            <SelectField
              label="Funding account"
              placeholder="Choose a bank account"
              options={accounts.map((account) => ({
                value: account.id,
                label: getBankAccountName(account, accounts),
              }))}
              value={selectedAccount?.id ?? ""}
              open={accountOpen}
              disabled={accounts.length === 1}
              onToggle={() => setAccountOpen(!accountOpen)}
              onSelect={(value) => {
                setAccountId(value);
                setAccountOpen(false);
                setErrors((previous) => ({ ...previous, account: undefined }));
              }}
              error={errors.account}
            />
          )}
          <TransactionDateField
            label="Payment date"
            value={date}
            error={dateError}
            onChange={(value) => {
              setEditedDate(value);
              setDateError(undefined);
              setErrors((previous) => ({ ...previous, amount: undefined }));
            }}
          />
          {newBalance !== undefined && (
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="font-body text-body text-muted">
                Bank balance after payment
              </Text>
              <Text
                className={`font-strong text-body ${newBalance < 0n ? "text-negative" : "text-ink"}`}
              >
                {formatAccountBalance(newBalance)}
              </Text>
            </View>
          )}
        </View>
      </Card>
      <Button
        label="Review payment"
        disabled={accounts.length === 0}
        onPress={reviewPayment}
      />
    </Page>
  );
}

export default function CreditCardStatementPaymentScreen() {
  const { cardId, month } = useLocalSearchParams<{
    cardId: string;
    month: string;
  }>();
  const router = useRouter();
  const state = useCreditCardStatement(cardId, month);
  const accounts = useBankAccounts();
  const returnToStatement = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace({
      pathname: "/statement/[cardId]",
      params: { cardId, month },
    });
  }, [cardId, month, router]);

  if (
    state.status === "ready" &&
    state.statement.month === month &&
    accounts.status === "ready"
  ) {
    return (
      <StatementPaymentForm
        key={`${cardId}:${month}`}
        cardId={cardId}
        state={state}
        accounts={accounts.accounts}
        returnToStatement={returnToStatement}
      />
    );
  }

  const message =
    state.status !== "ready"
      ? creditCardStatementMessages[state.status]
      : accounts.status === "loading"
        ? "Loading bank accounts…"
        : accounts.status === "failed"
          ? "Could not load bank accounts."
          : "This statement could not be found.";
  return (
    <Page
      title="Pay statement"
      date={state.today}
      includeBottomInset
      navigation={
        <BackLink
          label="Back to statement"
          accessibilityLabel="Back to statement"
          onPress={returnToStatement}
        />
      }
    >
      <Card>
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {message}
        </Text>
      </Card>
    </Page>
  );
}
