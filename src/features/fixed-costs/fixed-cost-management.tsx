import { useRef, useState } from "react";
import { Alert, View } from "react-native";

import {
  expenseCategoryOptions,
  isExpenseCategory,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import { FieldError, SelectField } from "../../shared/ui/select-field";

type ManagementAction = "category" | "end";

export function FixedCostManagement({
  currentCategory,
  endMessage,
  onChangeCategory,
  onEnd,
}: {
  currentCategory: ExpenseCategory;
  endMessage: string;
  onChangeCategory: (category: ExpenseCategory) => Promise<void>;
  onEnd: () => Promise<void>;
}) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>();
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [error, setError] = useState<string>();

  function openCategoryEditor() {
    setError(undefined);
    setCategory(currentCategory);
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
      if (action === "category" && category) {
        await onChangeCategory(category);
        closeCategoryEditor();
      } else if (action === "end") {
        await onEnd();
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
      endMessage,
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
            disabled={isSaving || category === currentCategory}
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
