import { useRef, useState } from "react";
import { Image, Keyboard, Modal, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import colors from "../../shared/ui/colors.json";
import { FieldError } from "../../shared/ui/select-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import {
  getActiveCategories,
  resolveCategory,
  type Category,
  type CategoryId,
} from "./category";
import { createCategory } from "./category-collection";
import { CategoryForm } from "./category-form";
import { CategoryIcon, type CategoryIconName } from "./category-icon";
import { getCategoryCollection, useCategories } from "./category-storage";

function CategoryRow({
  category,
  selected,
  onPress,
}: {
  category?: Category;
  selected?: boolean;
  onPress?: () => void;
}) {
  const rowStyle =
    "min-h-14 flex-row items-center gap-3 rounded-card border border-line bg-surface px-3 py-2";
  const content = (
    <>
      <View className="size-[38px] items-center justify-center rounded-field bg-mint">
        <CategoryIcon icon={category?.icon} />
      </View>
      <Text className="flex-1 font-emphasis text-body text-ink">
        {category?.name ?? "No category"}
      </Text>
      {selected && (
        <Text
          accessible={false}
          className="font-emphasis text-section text-positive"
        >
          ✓
        </Text>
      )}
    </>
  );
  if (!onPress) return <View className={rowStyle}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`${rowStyle} active:opacity-75`}
    >
      {content}
    </Pressable>
  );
}

export function CategoryField({
  value,
  onSelect,
  error,
  disabled,
}: {
  value?: CategoryId;
  onSelect: (value: CategoryId | undefined) => void;
  error?: string;
  disabled?: boolean;
}) {
  const [page, setPage] = useState<"selector" | "management" | "create">();
  const saving = useRef(false);
  const state = useCategories();
  const categories =
    state.status === "ready" ? getActiveCategories(state.items) : [];
  const selected = resolveCategory(categories, value);
  const valueLabel = selected?.name ?? "No category";

  function goBack() {
    if (saving.current) return;
    Keyboard.dismiss();
    if (page === "create") setPage("management");
    else if (page === "management") setPage("selector");
    else setPage(undefined);
  }

  function select(categoryId?: CategoryId) {
    onSelect(categoryId);
    setPage(undefined);
  }

  async function saveCategory(name: string, icon: CategoryIconName) {
    if (saving.current) return;
    saving.current = true;
    try {
      const result = await createCategory(await getCategoryCollection(), {
        name,
        icon,
      });
      if ("error" in result) return result.error;
      setPage("management");
    } finally {
      saving.current = false;
    }
  }

  return (
    <View className="gap-1.5">
      <Text className="font-strong text-caption text-ink">Category</Text>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel="Category"
        accessibilityValue={{ text: valueLabel }}
        accessibilityState={{ expanded: !!page, disabled }}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setPage("selector");
        }}
        className="min-h-11 flex-row items-center justify-between gap-2 rounded-field border border-line bg-surface px-3 py-2 active:opacity-75"
      >
        <View className="shrink flex-row items-center gap-2">
          {selected && <CategoryIcon icon={selected.icon} size={16} />}
          <Text
            className={`shrink font-body text-body ${selected ? "text-ink" : "text-muted"}`}
          >
            {valueLabel}
          </Text>
        </View>
        <Image
          accessible={false}
          source={require("../../shared/ui/assets/chevron-right.png")}
          tintColor={colors.muted}
          className="rotate-90"
        />
      </Pressable>
      <FieldError message={error} />
      <Modal
        visible={!!page}
        onRequestClose={goBack}
        presentationStyle="fullScreen"
      >
        {page === "create" && (
          <CategoryForm onBack={goBack} onSave={saveCategory} />
        )}
        {(page === "selector" || page === "management") && (
          <TransactionPage
            key={page}
            title={
              page === "selector" ? "Select category" : "Manage categories"
            }
            onBack={goBack}
          >
            {page === "selector" ? (
              <Button
                label="Manage categories"
                variant="secondary"
                onPress={() => setPage("management")}
              />
            ) : (
              <Button
                label="Create category"
                disabled={state.status !== "ready"}
                onPress={() => setPage("create")}
              />
            )}
            <View className="gap-2">
              {page === "selector" && (
                <CategoryRow selected={!selected} onPress={() => select()} />
              )}
              {state.status !== "ready" && (
                <Text
                  accessibilityLiveRegion="polite"
                  className="font-body text-body text-muted"
                >
                  {state.status === "loading"
                    ? "Loading categories…"
                    : "Could not load categories."}
                </Text>
              )}
              {categories.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  selected={page === "selector" && value === category.id}
                  onPress={
                    page === "selector" ? () => select(category.id) : undefined
                  }
                />
              ))}
            </View>
          </TransactionPage>
        )}
      </Modal>
    </View>
  );
}
