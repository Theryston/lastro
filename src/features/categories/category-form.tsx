import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { FieldError } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { defaultCategoryIcon, type Category } from "./category";
import {
  CategoryIcon,
  categoryIconNames,
  categoryIcons,
  type CategoryIconName,
} from "./category-icon";

const iconsPerRow = 6;
const iconRows = Array.from(
  { length: Math.ceil(categoryIconNames.length / iconsPerRow) },
  (_, index) =>
    categoryIconNames.slice(index * iconsPerRow, (index + 1) * iconsPerRow),
);

export function CategoryForm({
  category,
  onBack,
  onSave,
  onRequestDelete,
}: {
  category?: Category;
  onBack: () => void;
  onSave: (name: string, icon: CategoryIconName) => Promise<string | undefined>;
  onRequestDelete?: () => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? defaultCategoryIcon);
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
      title={category ? "Edit category" : "New category"}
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
        {iconRows.map((choices) => (
          <View key={choices[0]} className="flex-row gap-2">
            {choices.map((choice) => {
              const selected = choice === icon;
              return (
                <Pressable
                  key={choice}
                  accessibilityRole="radio"
                  accessibilityLabel={categoryIcons[choice].label}
                  accessibilityState={{ checked: selected }}
                  disabled={isSaving}
                  onPress={() => setIcon(choice)}
                  className={`min-h-11 flex-1 items-center justify-center rounded-field border active:opacity-75 ${selected ? "border-forest bg-lime" : "border-line bg-surface"}`}
                >
                  <CategoryIcon icon={choice} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Button
        label={isSaving ? "Saving category…" : "Save category"}
        disabled={isSaving}
        onPress={() => void save()}
      />
      {onRequestDelete && (
        <Button
          label="Delete category"
          variant="destructiveText"
          disabled={isSaving}
          onPress={onRequestDelete}
        />
      )}
    </TransactionPage>
  );
}
