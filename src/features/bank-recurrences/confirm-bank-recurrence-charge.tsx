import { useRef, useState } from "react";
import { Text } from "react-native";

import {
  formatLocalDateInput,
  parseLocalDateInput,
} from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { TransactionDateField } from "../../shared/ui/transaction-form-fields";
import type { BankRecurrenceChargeLink } from "../bank-transactions/bank-transaction";
import { getBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getBankRecurrenceCollection } from "./bank-recurrence-collection";
import {
  confirmBankRecurrenceCharge,
  isBankRecurrenceDebitDate,
} from "./bank-recurrence-confirmation";
import { getBankRecurrenceSkipCollection } from "./bank-recurrence-skip-collection";

export function ConfirmBankRecurrenceCharge({
  charge,
  today,
}: {
  charge: BankRecurrenceChargeLink;
  today: string;
}) {
  const [editedDate, setEditedDate] = useState<string>();
  const date = editedDate ?? formatLocalDateInput(today);
  const [dateError, setDateError] = useState<string>();
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  function changeDate(value: string) {
    setEditedDate(value);
    setDateError(undefined);
    setSaveError(false);
  }

  async function confirm() {
    if (saving.current) return;

    const movementDate = parseLocalDateInput(date);
    if (!movementDate || !isBankRecurrenceDebitDate(movementDate, today)) {
      setDateError("Enter a valid debit date on or before today.");
      return;
    }

    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    try {
      const [recurrences, transactions, skips] = await Promise.all([
        getBankRecurrenceCollection(),
        getBankTransactionCollection(),
        getBankRecurrenceSkipCollection(),
      ]);
      await confirmBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        { ...charge, movementDate },
        today,
      );
    } catch (error: unknown) {
      console.error("Lastro could not confirm the recurring charge.", error);
      setSaveError(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <TransactionDateField
        label="Actual debit date"
        value={date}
        error={dateError}
        disabled={isSaving}
        onChange={changeDate}
      />
      {saveError && (
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-negative"
        >
          Could not confirm the charge. Try again.
        </Text>
      )}
      <Button
        label={isSaving ? "Confirming charge…" : "Confirm charge"}
        disabled={isSaving}
        onPress={() => void confirm()}
      />
    </Card>
  );
}
