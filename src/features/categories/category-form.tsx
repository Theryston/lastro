import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { FieldError } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { defaultCategoryIcon } from "./category";
import {
  CategoryIcon,
  categoryIconNames,
  categoryIcons,
  type CategoryIconName,
} from "./category-icon";

export function CategoryForm({
  onBack,
  onSave,
}: {
  onBack: () => void;
  onSave: (name: string, icon: CategoryIconName) => Promise<string | undefined>;
}) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState(defaultCategoryIcon);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    Keyboard.dismiss();
    setIsSaving(true);
    try {
      const validationError = await onSave(name, icon);
      if (validationError) setError(validationError);
    } catch (error: unknown) {
      console.error("Lastro could not save the category.", error);
      setError("Could not save the category. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <TransactionPage
      title="New category"
      onBack={onBack}
      backDisabled={isSaving}
    >
      <View className="gap-1.5">
        <TextField
          label="Category name"
          placeholder="Enter a name"
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError(undefined);
          }}
          autoCapitalize="sentences"
          editable={!isSaving}
        />
        <FieldError message={error} />
      </View>
      <View className="gap-2">
        <Text
          accessibilityRole="header"
          className="font-emphasis text-section text-ink"
        >
          Category icon
        </Text>
        <Text className="font-body text-body text-muted">
          This icon identifies transactions in this category.
        </Text>
        <View className="flex-row flex-wrap">
          {categoryIconNames.map((choice) => {
            const selected = choice === icon;
            return (
              <View key={choice} className="w-1/6 p-1">
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={categoryIcons[choice].label}
                  accessibilityState={{ checked: selected }}
                  disabled={isSaving}
                  onPress={() => setIcon(choice)}
                  className={`min-h-11 items-center justify-center rounded-field border active:opacity-75 ${selected ? "border-forest bg-lime" : "border-line bg-surface"}`}
                >
                  <CategoryIcon icon={choice} />
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
      <Button
        label={isSaving ? "Saving category…" : "Save category"}
        disabled={isSaving}
        onPress={() => void save()}
      />
    </TransactionPage>
  );
}
