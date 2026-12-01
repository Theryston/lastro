import { useEffect, useRef, useState } from "react";
import { Keyboard, Modal, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { FieldError, SelectTrigger } from "../../shared/ui/select-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import {
  getActiveCategories,
  resolveCategory,
  type Category,
  type CategoryId,
} from "./category";
import { createCategory, updateCategory } from "./category-collection";
import {
  CategoryDeletionPages,
  useCategoryDeletion,
} from "./category-deletion-flow";
import { CategoryForm } from "./category-form";
import { CategoryIcon, type CategoryIconName } from "./category-icon";
import { CategoryRow } from "./category-row";
import { getCategoryCollection, useCategories } from "./category-storage";

type CategoryPage =
  { name: "selector" | "management" } | { name: "form"; category?: Category };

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
  const saving = useRef(false);
  const state = useCategories();
  const categories =
    state.status === "ready" ? getActiveCategories(state.items) : [];
  const selected =
    state.status === "ready" ? resolveCategory(state.items, value) : undefined;
  const previousActiveSelection = useRef<CategoryId | undefined>(undefined);
  const selectedId = selected?.id;
  const selectedIsDeleted = Boolean(selected?.deletedAt);
  const deletion = useCategoryDeletion(categories, (categoryId) => {
    if (
      previousActiveSelection.current === categoryId &&
      value === categoryId
    ) {
      previousActiveSelection.current = undefined;
      onSelect(undefined);
    }
    setPage({ name: "management" });
  });

  useEffect(() => {
    if (state.status !== "ready") return;

    const wasActive = previousActiveSelection.current === selectedId;
    previousActiveSelection.current = selectedIsDeleted
      ? undefined
      : selectedId;
    if (pageName && selectedIsDeleted && wasActive) onSelect(undefined);
  }, [onSelect, pageName, selectedId, selectedIsDeleted, state.status]);

  function goBack() {
    if (saving.current || deletion.handleBack()) return;
    Keyboard.dismiss();
    if (pageName === "form") setPage({ name: "management" });
    else if (pageName === "management") setPage({ name: "selector" });
    else setPage(undefined);
  }

  function select(categoryId?: CategoryId) {
    onSelect(categoryId);
    setPage(undefined);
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

  return (
    <View className="gap-1.5">
      <SelectTrigger
        label="Category"
        placeholder="No category"
        selectedLabel={selected?.name}
        selectedIcon={
          selected && <CategoryIcon icon={selected.icon} size={16} />
        }
        open={!!page}
        disabled={disabled}
        presentation="dialog"
        onPress={() => {
          Keyboard.dismiss();
          setPage({ name: "selector" });
        }}
      />
      <FieldError message={error} />
      <Modal
        visible={!!page}
        onRequestClose={goBack}
        presentationStyle="fullScreen"
      >
        {page?.name === "form" && (
          <>
            <View className={deletion.page ? "hidden" : "flex-1"}>
              <CategoryForm
                key={page.category?.id ?? "new-category"}
                category={page.category}
                onBack={goBack}
                onSave={(name, icon) =>
                  saveCategory(name, icon, page.category?.id)
                }
                onRequestDelete={
                  page.category &&
                  (() => {
                    if (!saving.current && page.category) {
                      void deletion.request(page.category);
                    }
                  })
                }
              />
            </View>
            {deletion.page && (
              <CategoryDeletionPages
                page={deletion.page}
                onBack={goBack}
                onCreateReplacement={() => {
                  deletion.handleBack();
                  setPage({ name: "form" });
                }}
              />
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
