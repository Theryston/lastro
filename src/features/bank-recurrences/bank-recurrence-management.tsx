import { useRef, useState } from "react";
import { Alert, View } from "react-native";

import {
  expenseCategoryOptions,
  isExpenseCategory,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import type { BankRecurrence } from "./bank-recurrence";
import {
  changeBankRecurrenceCategory,
  endBankRecurrence,
  getBankRecurrenceCollection,
} from "./bank-recurrence-collection";

type ManagementAction = "category" | "end";

export function BankRecurrenceManagement({
  recurrence,
}: {
  recurrence: BankRecurrence;
}) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>();
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [error, setError] = useState<string>();

  function openCategoryEditor() {
    setError(undefined);
    setCategory(recurrence.category);
    setCategoryOpen(true);
  }

  function closeCategoryEditor() {
    setCategory(undefined);
    setCategoryOpen(false);
    setError(undefined);
  }

  async function save(action: ManagementAction) {
    if (saving.current) return;

    saving.current = true;
    setIsSaving(true);
    setError(undefined);
    try {
      const recurrences = await getBankRecurrenceCollection();
      if (action === "category" && category) {
        await changeBankRecurrenceCategory(
          recurrences,
          recurrence.id,
          category,
        );
        closeCategoryEditor();
      } else if (action === "end") {
        await endBankRecurrence(recurrences, recurrence.id);
      }
    } catch (error: unknown) {
      console.error("Lastro could not update the fixed cost.", error);
      setError(
        action === "category"
          ? "Could not change category. Try again."
          : "Could not end the recurrence. Try again.",
      );
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  function confirmEnd() {
    Alert.alert(
      "End recurrence?",
      "Future scheduled charges will be cancelled. Charges due today or earlier stay open. Confirmed and skipped charges stay in your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End recurrence",
          style: "destructive",
          onPress: () => void save("end"),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <View className="gap-2">
      <FieldError message={error} />
      {category === undefined ? (
        <>
          <Button
            label="Change category"
            variant="secondary"
            disabled={isSaving}
            onPress={openCategoryEditor}
          />
          <Button
            label={isSaving ? "Ending recurrence…" : "End recurrence"}
            variant="secondary"
            disabled={isSaving}
            onPress={confirmEnd}
          />
        </>
      ) : (
        <>
          <SelectField
            label="Category"
            placeholder="Select a category"
            options={expenseCategoryOptions}
            value={category}
            open={categoryOpen}
            disabled={isSaving}
            onToggle={() => setCategoryOpen((open) => !open)}
            onSelect={(value) => {
              if (!isExpenseCategory(value)) return;
              setCategory(value);
              setCategoryOpen(false);
              setError(undefined);
            }}
          />
          <Button
            label={isSaving ? "Saving category…" : "Save category"}
            disabled={isSaving || category === recurrence.category}
            onPress={() => void save("category")}
          />
          <Button
            label="Cancel"
            variant="secondary"
            disabled={isSaving}
            onPress={closeCategoryEditor}
          />
        </>
      )}
    </View>
  );
}
