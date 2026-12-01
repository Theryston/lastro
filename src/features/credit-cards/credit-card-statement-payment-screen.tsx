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
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import { formatCreditCardAmount } from "./credit-card";
import { CreditCardStatementBadges } from "./credit-card-statement-panels";
import {
  acknowledgeCreditCardStatementPayment,
  formatStatementPaymentAmountInput,
  getBankBalanceAfterStatementPayment,
  getCreditCardStatementPaymentStorage,
  getRecordedStatementPayment,
  getRemainingBalanceAfterPayment,
  getStatementPaymentDateError,
  reopenUnrecordedStatementPayment,
  stageCreditCardStatementPayment,
  submitPendingCreditCardStatementPayment,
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
function StatementPaymentForm({
  cardId,
  month,
  state,
  accounts,
  returnToStatement,
}: {
  cardId: string;
  month: string;
  state: StatementState;
  accounts: readonly BankAccount[];
  returnToStatement: () => void;
}) {
  const router = useRouter();
  const { card, cardName, today, bankTransactions, purchaseRecords, payments } =
    state;
  const todayKey = getLocalDateKey(today);
  const [openedOn] = useState(() =>
    state.statement.month === month
      ? (state.pendingPayment?.openedOn ?? todayKey)
      : undefined,
  );
  const [defaultAmount] = useState(
    () => state.statement.remainingBalanceInCents,
  );
  const [date, setDate] = useState(() => formatLocalDateInput(todayKey));
  const [selectedAmountMode, setAmountMode] = useState<"full" | "custom">(
    "full",
  );
  const [customAmount, setCustomAmount] = useState("");
  const [dateError, setDateError] = useState<string>();
  const [accountId, setAccountId] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; account?: string }>(
    {},
  );
  const [review, setReview] = useState<CreditCardStatementPaymentInput>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const savingRef = useRef(false);
  const statement =
    openedOn && state.statement.month !== month
      ? getCreditCardStatement(
          card,
          todayKey,
          purchaseRecords,
          month,
          state.recurrences,
          payments,
          [month],
        )
      : state.statement;
  const pending =
    state.pendingPayment?.statementMonth === month
      ? state.pendingPayment
      : undefined;
  const recorded =
    pending &&
    getRecordedStatementPayment(
      payments.find(({ id }) => id === pending.id),
      pending,
    );
  const movementDate = parseLocalDateInput(date);
  const invalidDate = getStatementPaymentDateError(
    movementDate,
    statement.firstDate,
    todayKey,
  );
  const cycleLabel = formatDateOnlyMonth(statement.closingDate);
  const statementLabel = `${cardName} · ${cycleLabel}`;
  const selectedAccount = getSelectedAccount(accounts, accountId);
  const hasDefaultAmount = defaultAmount > 0n;
  const amountMode = hasDefaultAmount ? selectedAmountMode : "custom";
  const previewAmount =
    amountMode === "full"
      ? Number(defaultAmount)
      : parsePositiveBrlAmountInCents(customAmount);
  const payment =
    selectedAccount &&
    movementDate &&
    !invalidDate &&
    previewAmount &&
    Number.isSafeInteger(previewAmount)
      ? {
          cardId,
          statementMonth: month,
          accountId: selectedAccount.id,
          movementDate,
          amountInCents: previewAmount,
        }
      : undefined;
  const newBalance =
    payment &&
    getBankBalanceAfterStatementPayment(
      accounts,
      bankTransactions,
      today,
      payment,
    );

  const leaveReceipt = useCallback(
    async (navigate: () => void) => {
      if (savingRef.current || !pending || !recorded) return;
      savingRef.current = true;
      setSaving(true);
      setSaveError(undefined);
      try {
        await acknowledgeCreditCardStatementPayment(
          await getCreditCardStatementPaymentStorage(),
          pending,
        );
        navigate();
      } catch (error: unknown) {
        console.error(
          "Lastro could not acknowledge the payment receipt.",
          error,
        );
        setSaveError("Could not close the receipt. Try again.");
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [pending, recorded],
  );

  const goBack = useCallback(() => {
    if (savingRef.current) return;
    if (recorded) {
      void leaveReceipt(returnToStatement);
    } else if (review && !pending) {
      setReview(undefined);
      setSaveError(undefined);
    } else {
      Keyboard.dismiss();
      returnToStatement();
    }
  }, [recorded, leaveReceipt, review, pending, returnToStatement]);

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
    setDateError(invalidDate);
    if (!movementDate || invalidDate) return;

    const amountError =
      !previewAmount || !Number.isSafeInteger(previewAmount)
        ? "Enter a valid amount greater than zero."
        : undefined;
    const accountError = selectedAccount
      ? undefined
      : accounts.length === 0
        ? "Add a bank account before recording a payment."
        : "Select the bank account you paid from.";
    setErrors({ amount: amountError, account: accountError });
    if (!payment) return;

    Keyboard.dismiss();
    setReview({ ...payment, id: randomUUID() });
  }

  async function confirmPayment(payment: CreditCardStatementPaymentInput) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      const storage = await getCreditCardStatementPaymentStorage();
      const today = getLocalDateKey();
      await stageCreditCardStatementPayment(storage, payment, today, openedOn);
      await submitPendingCreditCardStatementPayment(storage, payment, today);
      setReview(undefined);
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

  async function editPendingPayment() {
    if (savingRef.current || !pending) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(undefined);
    try {
      await reopenUnrecordedStatementPayment(
        await getCreditCardStatementPaymentStorage(),
        pending,
      );
      setCustomAmount(formatStatementPaymentAmountInput(pending.amountInCents));
      setAmountMode("custom");
      setDate(formatLocalDateInput(pending.movementDate));
      setAccountId(pending.accountId);
      setReview(undefined);
    } catch (error: unknown) {
      if (error instanceof StatementPaymentInputError) {
        setSaveError(error.message);
      } else {
        console.error("Lastro could not restore the payment form.", error);
        setSaveError("Could not edit the payment. Try again.");
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (!openedOn) {
    return (
      <StatementPaymentUnavailable
        today={today}
        message="This statement could not be found."
        returnToStatement={returnToStatement}
      />
    );
  }

  const backLabel =
    review && !pending ? "Back to payment" : "Back to statement";
  const navigation = (
    <BackLink
      label={backLabel}
      accessibilityLabel={backLabel}
      disabled={saving}
      onPress={goBack}
    />
  );

  const result = pending ?? review;
  if (result) {
    const displayedPayment = recorded ?? result;
    const account = accounts.find(
      ({ id }) => id === displayedPayment.accountId,
    );
    const remainingInCents = recorded
      ? statement.remainingBalanceInCents
      : getRemainingBalanceAfterPayment(
          card,
          todayKey,
          purchaseRecords,
          payments,
          result,
        );
    const bankBalanceInCents = getBankBalanceAfterStatementPayment(
      accounts,
      bankTransactions,
      today,
      displayedPayment,
      recorded?.id,
    );
    return (
      <Page
        title={recorded ? "Payment recorded" : "Review payment"}
        date={today}
        includeBottomInset
        navigation={navigation}
      >
        <TransactionSummary
          label={recorded ? cycleLabel : "Payment amount"}
          amountLabel={formatCreditCardAmount(displayedPayment.amountInCents)}
          confirmed={Boolean(recorded)}
        />
        <TransactionFields
          rows={[
            { label: "Statement", value: statementLabel },
            {
              label: "Funding account",
              value: account
                ? getBankAccountName(account, accounts)
                : "Bank account",
            },
            {
              label: "Payment date",
              value: formatDateOnly(displayedPayment.movementDate),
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
        <FieldError message={saveError} />
        {recorded ? (
          <>
            <Button label="View statement" disabled={saving} onPress={goBack} />
            <Button
              label="View bank statement"
              variant="secondary"
              disabled={saving}
              onPress={() =>
                void leaveReceipt(() =>
                  router.replace({
                    pathname: "/bank-accounts/[accountId]",
                    params: {
                      accountId: recorded.accountId,
                      month: recorded.movementDate.slice(0, 7),
                    },
                  }),
                )
              }
            />
          </>
        ) : (
          <>
            <Button
              label={saving ? "Recording payment…" : "Confirm payment"}
              disabled={saving}
              onPress={() => void confirmPayment(result)}
            />
            {pending && (
              <Button
                label="Edit payment"
                variant="secondary"
                disabled={saving}
                onPress={() => void editPendingPayment()}
              />
            )}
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
          <Text className="min-w-0 flex-1 font-emphasis text-body text-light">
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
          {hasDefaultAmount && (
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
          )}
          {amountMode === "full" &&
            defaultAmount !== statement.remainingBalanceInCents && (
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="font-body text-body text-muted">
                  Payment amount
                </Text>
                <Text className="font-strong text-body text-ink">
                  {formatCreditCardAmount(defaultAmount)}
                </Text>
              </View>
            )}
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
              setDate(value);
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

  if (state.status === "ready" && accounts.status === "ready") {
    return (
      <StatementPaymentForm
        key={`${cardId}:${month}`}
        cardId={cardId}
        month={month}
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
    <StatementPaymentUnavailable
      today={state.today}
      message={message}
      returnToStatement={returnToStatement}
    />
  );
}

function StatementPaymentUnavailable({
  today,
  message,
  returnToStatement,
}: {
  today: Date;
  message: string;
  returnToStatement: () => void;
}) {
  return (
    <Page
      title="Pay statement"
      date={today}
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
