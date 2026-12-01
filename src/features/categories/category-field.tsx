import { useEffect, useRef, useState } from "react";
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
import { createCategory, updateCategory } from "./category-collection";
import {
  deleteCategory,
  getCategoryDeletionStorage,
} from "./category-deletion";
import { CategoryForm } from "./category-form";
import { CategoryIcon, type CategoryIconName } from "./category-icon";
import { getCategoryCollection, useCategories } from "./category-storage";

type CategoryPage =
  | { name: "selector" | "management" }
  | { name: "form"; category?: Category; confirmingDeletion?: boolean };

const chevron = require("../../shared/ui/assets/chevron-right.png");

function CategoryRow({
  category,
  selected,
  onPress,
}: {
  category?: Category;
  selected?: boolean;
  onPress: () => void;
}) {
  const isSelection = selected !== undefined;
  return (
    <Pressable
      accessibilityRole={isSelection ? "radio" : "button"}
      accessibilityState={isSelection ? { checked: selected } : undefined}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 active:opacity-75"
    >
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
      {!isSelection && (
        <Image accessible={false} source={chevron} tintColor={colors.muted} />
      )}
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
  const [page, setPage] = useState<CategoryPage>();
  const pageName = page?.name;
  const categoryBeingDeleted =
    page?.name === "form" && page.confirmingDeletion
      ? page.category
      : undefined;
  const saving = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState<string>();
  const state = useCategories();
  const categories =
    state.status === "ready" ? getActiveCategories(state.items) : [];
  const selected =
    state.status === "ready" ? resolveCategory(state.items, value) : undefined;
  const valueLabel = selected?.name ?? "No category";
  const previousActiveSelection = useRef<CategoryId | undefined>(undefined);
  const selectedId = selected?.id;
  const selectedIsDeleted = Boolean(selected?.deletedAt);

  useEffect(() => {
    if (state.status !== "ready") return;

    const wasActive = previousActiveSelection.current === selectedId;
    previousActiveSelection.current = selectedIsDeleted
      ? undefined
      : selectedId;
    if (pageName && selectedIsDeleted && wasActive) onSelect(undefined);
  }, [onSelect, pageName, selectedId, selectedIsDeleted, state.status]);

  function goBack() {
    if (saving.current) return;
    Keyboard.dismiss();
    if (page?.name === "form" && page.confirmingDeletion) {
      setPage({ ...page, confirmingDeletion: false });
    } else if (pageName === "form") setPage({ name: "management" });
    else if (pageName === "management") setPage({ name: "selector" });
    else setPage(undefined);
  }

  function select(categoryId?: CategoryId) {
    onSelect(categoryId);
    setPage(undefined);
  }

  function requestDeletion() {
    if (page?.name !== "form" || !page.category || saving.current) return;
    Keyboard.dismiss();
    setDeletionError(undefined);
    setPage({ ...page, confirmingDeletion: true });
  }

  async function saveCategory(
    name: string,
    icon: CategoryIconName,
    categoryId?: CategoryId,
  ) {
    if (saving.current) return;
    saving.current = true;
    try {
      const collection = await getCategoryCollection();
      const result = categoryId
        ? await updateCategory(collection, categoryId, { name, icon })
        : await createCategory(collection, { name, icon });
      if ("error" in result) return result.error;
      setPage({ name: "management" });
    } finally {
      saving.current = false;
    }
  }

  async function confirmDeletion(categoryId: CategoryId) {
    if (saving.current) return;
    saving.current = true;
    setIsDeleting(true);
    setDeletionError(undefined);
    try {
      const storage = await getCategoryDeletionStorage();
      const result = await deleteCategory(storage, categoryId);
      switch (result.status) {
        case "deleted":
          setPage({ name: "management" });
          break;
        case "replacement-required":
          setDeletionError(
            "Active recurrences use this category. Change their category before deleting it.",
          );
          break;
        case "unavailable":
          setDeletionError("This category is no longer available.");
          break;
      }
    } catch (error: unknown) {
      console.error("Lastro could not delete the category.", error);
      setDeletionError("Could not delete the category. Try again.");
    } finally {
      saving.current = false;
      setIsDeleting(false);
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
          setPage({ name: "selector" });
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
          source={chevron}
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
        {page?.name === "form" && (
          <>
            <View className={page.confirmingDeletion ? "hidden" : "flex-1"}>
              <CategoryForm
                category={page.category}
                onBack={goBack}
                onSave={(name, icon) =>
                  saveCategory(name, icon, page.category?.id)
                }
                onRequestDelete={page.category && requestDeletion}
              />
            </View>
            {categoryBeingDeleted && (
              <TransactionPage
                title="Delete category?"
                onBack={goBack}
                backDisabled={isDeleting}
              >
                <Text className="font-body text-body text-ink">
                  {categoryBeingDeleted.name} will be removed from the category
                  list. Your history will keep its name and icon.
                </Text>
                <FieldError message={deletionError} />
                <Button
                  label={isDeleting ? "Deleting category…" : "Delete category"}
                  disabled={isDeleting}
                  onPress={() => void confirmDeletion(categoryBeingDeleted.id)}
                />
                <Button
                  label="Cancel"
                  variant="secondary"
                  disabled={isDeleting}
                  onPress={goBack}
                />
              </TransactionPage>
            )}
          </>
        )}
        {(pageName === "selector" || pageName === "management") && (
          <TransactionPage
            key={pageName}
            title={
              pageName === "selector" ? "Select category" : "Manage categories"
            }
            onBack={goBack}
          >
            {pageName === "selector" ? (
              <Button
                label="Manage categories"
                variant="secondary"
                onPress={() => setPage({ name: "management" })}
              />
            ) : (
              <Button
                label="Create category"
                disabled={state.status !== "ready"}
                onPress={() => setPage({ name: "form" })}
              />
            )}
            <View className="gap-2">
              {pageName === "selector" && (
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
                  selected={
                    pageName === "selector" ? value === category.id : undefined
                  }
                  onPress={
                    pageName === "selector"
                      ? () => select(category.id)
                      : () => setPage({ name: "form", category })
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
