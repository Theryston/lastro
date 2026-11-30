import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import type { BankRecurrenceChargeLink } from "../bank-transactions/bank-transaction";
import { getBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getBankRecurrenceCollection } from "./bank-recurrence-collection";
import {
  getBankRecurrenceSkipCollection,
  reopenBankRecurrenceCharge,
  skipBankRecurrenceCharge,
} from "./bank-recurrence-skip-collection";

const actions = {
  skip: {
    idle: "Skip",
    saving: "Skipping charge…",
    save: skipBankRecurrenceCharge,
  },
  reopen: {
    idle: "Reopen charge",
    saving: "Reopening charge…",
    save: reopenBankRecurrenceCharge,
  },
};

export function BankRecurrenceSkipAction({
  action,
  charge,
  today,
}: {
  action: keyof typeof actions;
  charge: BankRecurrenceChargeLink;
  today: string;
}) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const { idle, saving: savingLabel, save } = actions[action];

  async function submit() {
    if (saving.current) return;

    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    try {
      const [recurrences, transactions, skips] = await Promise.all([
        getBankRecurrenceCollection(),
        getBankTransactionCollection(),
        getBankRecurrenceSkipCollection(),
      ]);
      await save(recurrences, transactions, skips, charge, today);
    } catch (error: unknown) {
      console.error(`Lastro could not ${action} the recurring charge.`, error);
      setSaveError(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <View className="gap-2">
      {saveError && (
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-negative"
        >
          Could not {action} the charge. Try again.
        </Text>
      )}
      <Button
        label={isSaving ? savingLabel : idle}
        variant="secondary"
        disabled={isSaving}
        onPress={() => void submit()}
      />
    </View>
  );
}
