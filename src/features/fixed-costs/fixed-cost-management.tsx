import { useRef, useState } from "react";
import { Alert, View } from "react-native";

import { expenseCategoryOptions } from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import type { CategoryId } from "../categories/category";
import { CategoryField } from "../categories/category-field";

type ManagementAction = "category" | "end";

export function FixedCostManagement({
  currentCategory,
  endMessage,
  legacyCategory,
  onChangeCategory,
  onEnd,
}: {
  currentCategory?: CategoryId;
  endMessage: string;
  legacyCategory?: boolean;
  onChangeCategory: (category: CategoryId | undefined) => Promise<void>;
  onEnd: () => Promise<void>;
}) {
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [categoryEdit, setCategoryEdit] = useState<{ category?: CategoryId }>();
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [error, setError] = useState<string>();

  function openCategoryEditor() {
    setError(undefined);
    setCategoryEdit({ category: currentCategory });
    setCategoryOpen(!!legacyCategory);
  }

  function closeCategoryEditor() {
    setCategoryEdit(undefined);
    setCategoryOpen(false);
    setError(undefined);
  }

  function selectCategory(category?: CategoryId) {
    setCategoryEdit({ category });
    setCategoryOpen(false);
    setError(undefined);
  }

  async function save(action: ManagementAction) {
    if (saving.current) return;

    saving.current = true;
    setIsSaving(true);
    setError(undefined);
    try {
      if (action === "category" && categoryEdit) {
        await onChangeCategory(categoryEdit.category);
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
      {!categoryEdit ? (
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
          {legacyCategory ? (
            <SelectField
              label="Category"
              placeholder="Select a category"
              options={expenseCategoryOptions}
              value={categoryEdit.category ?? ""}
              open={categoryOpen}
              disabled={isSaving}
              onToggle={() => setCategoryOpen((open) => !open)}
              onSelect={selectCategory}
            />
          ) : (
            <CategoryField
              value={categoryEdit.category}
              disabled={isSaving}
              onSelect={selectCategory}
            />
          )}
          <Button
            label={isSaving ? "Saving category…" : "Save category"}
            disabled={isSaving || categoryEdit.category === currentCategory}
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
