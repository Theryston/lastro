import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Text } from "react-native";

import {
  formatLocalDateInput,
  getLocalDateKey,
  parseLocalDateInput,
} from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import { TransactionDateField } from "../../shared/ui/transaction-form-fields";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { getBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getBankRecurrenceCollection } from "./bank-recurrence-collection";
import {
  correctBankRecurrenceDebitDate,
  isBankRecurrenceDebitDate,
} from "./bank-recurrence-confirmation";

export function EditBankRecurrenceDebitDate({
  transactionId,
  movementDate,
  returnToDetail,
}: {
  transactionId: string;
  movementDate: string;
  returnToDetail: () => void;
}) {
  const [date, setDate] = useState(() => formatLocalDateInput(movementDate));
  const [dateError, setDateError] = useState<string>();
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => saving.current,
      );
      return () => subscription.remove();
    }, []),
  );

  function changeDate(value: string) {
    setDate(value);
    setDateError(undefined);
    setSaveError(false);
  }

  async function saveDate() {
    if (saving.current) return;

    const actualDate = parseLocalDateInput(date);
    const today = getLocalDateKey();
    if (!actualDate || !isBankRecurrenceDebitDate(actualDate, today)) {
      setDateError("Enter a valid debit date on or before today.");
      return;
    }

    Keyboard.dismiss();
    saving.current = true;
    setIsSaving(true);
    setSaveError(false);

    try {
      const [recurrences, transactions] = await Promise.all([
        getBankRecurrenceCollection(),
        getBankTransactionCollection(),
      ]);
      await correctBankRecurrenceDebitDate(
        recurrences,
        transactions,
        transactionId,
        actualDate,
        today,
      );
    } catch (error: unknown) {
      console.error("Lastro could not update the recurring debit date.", error);
      saving.current = false;
      setIsSaving(false);
      setSaveError(true);
      return;
    }

    returnToDetail();
  }

  return (
    <TransactionPage
      title="Edit actual debit date"
      onBack={() => {
        if (!saving.current) returnToDetail();
      }}
      backDisabled={isSaving}
    >
      <TransactionDateField
        label="Actual debit date"
        value={date}
        error={dateError}
        onChange={changeDate}
      />
      {saveError && (
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-negative"
        >
          Could not save the debit date. Try again.
        </Text>
      )}
      <Button
        label={isSaving ? "Saving date…" : "Save date"}
        disabled={isSaving}
        onPress={() => void saveDate()}
      />
    </TransactionPage>
  );
}
