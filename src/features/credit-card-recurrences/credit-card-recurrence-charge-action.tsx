import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import type { CreditCardRecurrenceChargeLink } from "../credit-cards/credit-card-purchase";
import type { CreditCardRecurrenceChargeAction } from "./credit-card-recurrence";
import { getCreditCardRecurrenceStorage } from "./credit-card-recurrence-collection";
import { correctCreditCardRecurrenceCharge } from "./credit-card-recurrence-correction";

const actions = {
  skip: { label: "Skip charge", pendingLabel: "Skipping charge…" },
  remove: { label: "Remove posted charge", pendingLabel: "Removing charge…" },
  restore: { label: "Restore charge", pendingLabel: "Restoring charge…" },
};

export function CreditCardRecurrenceChargeActionButton({
  action,
  charge,
}: {
  action: CreditCardRecurrenceChargeAction;
  charge: CreditCardRecurrenceChargeLink;
}) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const { label, pendingLabel } = actions[action];

  async function submit() {
    if (saving.current) return;

    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    try {
      await correctCreditCardRecurrenceCharge(
        await getCreditCardRecurrenceStorage(),
        charge,
        action,
      );
    } catch (error: unknown) {
      console.error(
        `Lastro could not ${action} the recurring card charge.`,
        error,
      );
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
        label={isSaving ? pendingLabel : label}
        variant="secondary"
        disabled={isSaving}
        onPress={() => void submit()}
      />
    </View>
  );
}
