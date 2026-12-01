import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import {
  formatLocalDateInput,
  getLocalDateKey,
  parseLocalDateInput,
} from "../../shared/finance/local-date";
import { parsePositiveBrlAmountInCents } from "../../shared/finance/parse-brl-amount";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionDateField } from "../../shared/ui/transaction-form-fields";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import {
  formatAccountBalance,
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { getBankOverview } from "../bank-accounts/bank-overview";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import {
  getCreditCardStatementPaymentStorage,
  getStatementPaymentDateError,
  StatementPaymentInputError,
  updateCreditCardStatementPayment,
} from "./credit-card-statement-payment";
import type { CreditCardStatementPayment } from "./credit-card-statement";

export function EditCreditCardStatementPayment({
  payment,
  statementLabel,
  firstDate,
  accounts,
  transactions,
  today,
  onDone,
}: {
  payment: CreditCardStatementPayment;
  statementLabel: string;
  firstDate: string;
  accounts: readonly BankAccount[];
  transactions: readonly BankTransaction[];
  today: Date;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(() => {
    const cents = String(payment.amountInCents).padStart(3, "0");
    return {
      amount: `${cents.slice(0, -2)},${cents.slice(-2)}`,
      accountId: payment.accountId,
      date: formatLocalDateInput(payment.movementDate),
    };
  });
  const [accountOpen, setAccountOpen] = useState(false);
  const [errors, setErrors] = useState<
    Partial<Record<keyof typeof draft, string>>
  >({});
  const [saveError, setSaveError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  const amountInCents = parsePositiveBrlAmountInCents(draft.amount);
  const account = getSelectedAccount(accounts, draft.accountId);
  const movementDate = parseLocalDateInput(draft.date);
  const todayKey = getLocalDateKey(today);
  const dateError = getStatementPaymentDateError(
    movementDate,
    firstDate,
    todayKey,
  );

  let bankBalance: bigint | undefined;
  if (account && amountInCents && !dateError) {
    const { accountBalances } = getBankOverview(accounts, transactions, today);
    const originalDebit =
      account.id === payment.accountId && payment.movementDate <= todayKey
        ? BigInt(payment.amountInCents)
        : 0n;
    bankBalance =
      (accountBalances.get(account.id) ?? 0n) +
      originalDebit -
      BigInt(amountInCents);
  }

  const goBack = useCallback(() => {
    if (saving.current) return;
    Keyboard.dismiss();
    onDone();
  }, [onDone]);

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

  function changeField(field: keyof typeof draft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setSaveError(undefined);
  }

  async function saveChanges() {
    if (saving.current) return;
    setErrors({
      amount: amountInCents
        ? undefined
        : "Enter a valid amount greater than zero.",
      accountId: account ? undefined : "Select the bank account you paid from.",
      date: dateError,
    });
    if (!account || !amountInCents || !movementDate || dateError) return;

    Keyboard.dismiss();
    saving.current = true;
    setIsSaving(true);
    setSaveError(undefined);
    try {
      await updateCreditCardStatementPayment(
        await getCreditCardStatementPaymentStorage(),
        payment.id,
        { amountInCents, movementDate, accountId: account.id },
      );
      onDone();
    } catch (error: unknown) {
      if (error instanceof StatementPaymentInputError) {
        setSaveError(error.message);
      } else {
        console.error("Lastro could not update the statement payment.", error);
        setSaveError("Could not save the payment changes. Try again.");
      }
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <TransactionPage
      title="Edit payment"
      onBack={goBack}
      backDisabled={isSaving}
    >
      <TransactionFields
        rows={[{ label: "Target statement", value: statementLabel }]}
      />
      <Card>
        <View className="gap-3" pointerEvents={isSaving ? "none" : "auto"}>
          <View className="gap-1.5">
            <TextField
              label="Payment amount (R$)"
              value={draft.amount}
              onChangeText={(value) => changeField("amount", value)}
              keyboardType="decimal-pad"
              placeholder="0,00"
            />
            <FieldError message={errors.amount} />
          </View>
          <SelectField
            label="Funding account"
            placeholder="Choose a bank account"
            options={accounts.map((option) => ({
              value: option.id,
              label: getBankAccountName(option, accounts),
            }))}
            value={account?.id ?? ""}
            open={accountOpen}
            disabled={accounts.length === 1 && Boolean(account)}
            onToggle={() => setAccountOpen(!accountOpen)}
            onSelect={(value) => {
              changeField("accountId", value);
              setAccountOpen(false);
            }}
            error={errors.accountId}
          />
          <TransactionDateField
            label="Payment date"
            value={draft.date}
            error={errors.date}
            onChange={(value) => changeField("date", value)}
          />
          {bankBalance !== undefined && (
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="font-body text-body text-muted">
                Bank balance after payment
              </Text>
              <Text
                className={`font-strong text-body ${bankBalance < 0n ? "text-negative" : "text-ink"}`}
              >
                {formatAccountBalance(bankBalance)}
              </Text>
            </View>
          )}
        </View>
      </Card>
      <FieldError message={saveError} />
      <Button
        label={isSaving ? "Saving changes…" : "Save changes"}
        disabled={isSaving}
        onPress={() => void saveChanges()}
      />
    </TransactionPage>
  );
}
