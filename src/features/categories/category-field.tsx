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
  getCategoryDeletionPreview,
  getCategoryDeletionStorage,
  type CategoryDeletionPreview,
} from "./category-deletion";
import { CategoryForm } from "./category-form";
import { CategoryIcon, type CategoryIconName } from "./category-icon";
import { getCategoryCollection, useCategories } from "./category-storage";

type CategoryPage =
  | { name: "selector" | "management" }
  | { name: "form"; category?: Category; confirmingDeletion?: boolean };

type DeletionState = {
  preview?: CategoryDeletionPreview;
  replacementId?: CategoryId;
  choosingReplacement?: boolean;
  retryRequired?: boolean;
  error?: string;
};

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
  const [deletion, setDeletion] = useState<DeletionState>({});
  const state = useCategories();
  const categories =
    state.status === "ready" ? getActiveCategories(state.items) : [];
  const selected =
    state.status === "ready" ? resolveCategory(state.items, value) : undefined;
  const valueLabel = selected?.name ?? "No category";
  const previousActiveSelection = useRef<CategoryId | undefined>(undefined);
  const selectedId = selected?.id;
  const selectedIsDeleted = Boolean(selected?.deletedAt);
  const replacementChoices = categoryBeingDeleted
    ? categories.filter(({ id }) => id !== categoryBeingDeleted.id)
    : [];
  const replacement = replacementChoices.find(
    ({ id }) => id === deletion.replacementId,
  );
  const affectedCount = deletion.preview?.affectedCount ?? 0;
  const needsReplacement = affectedCount > 0;

  useEffect(() => {
    if (state.status !== "ready") return;

    const wasActive = previousActiveSelection.current === selectedId;
    previousActiveSelection.current = selectedIsDeleted
      ? undefined
      : selectedId;
    if (pageName && selectedIsDeleted && wasActive) onSelect(undefined);
  }, [onSelect, pageName, selectedId, selectedIsDeleted, state.status]);

  function goBack() {
    if (saving.current || (categoryBeingDeleted && deletion.retryRequired))
      return;
    Keyboard.dismiss();
    if (page?.name === "form" && page.confirmingDeletion) {
      if (deletion.choosingReplacement) {
        setDeletion({ ...deletion, choosingReplacement: false });
      } else {
        setPage({ ...page, confirmingDeletion: false });
      }
    } else if (pageName === "form") setPage({ name: "management" });
    else if (pageName === "management") setPage({ name: "selector" });
    else setPage(undefined);
  }

  function select(categoryId?: CategoryId) {
    onSelect(categoryId);
    setPage(undefined);
  }

  async function requestDeletion() {
    if (page?.name !== "form" || !page.category || saving.current) return;
    const { id } = page.category;
    Keyboard.dismiss();
    setDeletion({});
    setPage({ ...page, confirmingDeletion: true });
    saving.current = true;
    setIsDeleting(true);
    try {
      const storage = await getCategoryDeletionStorage();
      const preview = await getCategoryDeletionPreview(storage, id);
      setDeletion(
        preview
          ? { preview }
          : { error: "This category is no longer available." },
      );
    } catch (error: unknown) {
      console.error(
        "Lastro could not check the category before deletion.",
        error,
      );
      setDeletion({
        error: "Could not check the category. Go back and try again.",
      });
    } finally {
      saving.current = false;
      setIsDeleting(false);
    }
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
    if (saving.current || !deletion.preview) return;
    saving.current = true;
    setIsDeleting(true);
    setDeletion({ ...deletion, error: undefined });
    try {
      const storage = await getCategoryDeletionStorage();
      const result = await deleteCategory(storage, categoryId, {
        impact: deletion.preview.impact,
        replacementId: needsReplacement ? replacement?.id : undefined,
      });
      switch (result.status) {
        case "deleted":
          if (
            previousActiveSelection.current === categoryId &&
            value === categoryId
          ) {
            previousActiveSelection.current = undefined;
            onSelect(undefined);
          }
          setPage({ name: "management" });
          break;
        case "confirmation-changed":
          setDeletion({
            preview: result,
            replacementId: replacement?.id,
            error:
              "The affected recurrences changed. Review the deletion again.",
          });
          break;
        case "invalid-replacement":
        case "replacement-required":
          setDeletion({
            preview: result,
            error: "Choose an available replacement category.",
          });
          break;
        case "unavailable":
          setDeletion({ error: "This category is no longer available." });
          break;
        case "retry-required":
          console.error(
            "Lastro could not finish deleting the category.",
            result.error,
          );
          setDeletion({
            ...deletion,
            retryRequired: true,
            error: "Could not finish the deletion. Try again to complete it.",
          });
          break;
      }
    } catch (error: unknown) {
      console.error("Lastro could not delete the category.", error);
      setDeletion({
        ...deletion,
        error: "Could not delete the category. Try again.",
      });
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
                key={page.category?.id ?? "new-category"}
                category={page.category}
                onBack={goBack}
                onSave={(name, icon) =>
                  saveCategory(name, icon, page.category?.id)
                }
                onRequestDelete={
                  page.category && (() => void requestDeletion())
                }
              />
            </View>
            {categoryBeingDeleted && deletion.choosingReplacement && (
              <TransactionPage title="Select replacement" onBack={goBack}>
                {replacementChoices.map((option) => (
                  <CategoryRow
                    key={option.id}
                    category={option}
                    selected={option.id === deletion.replacementId}
                    onPress={() =>
                      setDeletion({
                        ...deletion,
                        replacementId: option.id,
                        choosingReplacement: false,
                        error: undefined,
                      })
                    }
                  />
                ))}
              </TransactionPage>
            )}
            {categoryBeingDeleted && !deletion.choosingReplacement && (
              <TransactionPage
                title="Delete category?"
                onBack={goBack}
                backDisabled={isDeleting || deletion.retryRequired}
              >
                <Text className="font-body text-body text-ink">
                  {categoryBeingDeleted.name} will be removed from the category
                  list. Your history will keep its name and icon.
                </Text>
                {needsReplacement && (
                  <>
                    <Text className="font-body text-body text-ink">
                      {affectedCount === 1
                        ? "1 active recurrence uses this category."
                        : `${affectedCount} active recurrences use this category.`}
                    </Text>
                    {replacementChoices.length > 0 ? (
                      <View className="gap-1.5">
                        <Text className="font-strong text-caption text-ink">
                          Replacement category
                        </Text>
                        <Button
                          label={replacement?.name ?? "Choose replacement"}
                          variant="secondary"
                          disabled={isDeleting || deletion.retryRequired}
                          onPress={() =>
                            setDeletion({
                              ...deletion,
                              choosingReplacement: true,
                            })
                          }
                        />
                      </View>
                    ) : (
                      <>
                        <Text className="font-body text-body text-ink">
                          Create another category before deleting this one.
                        </Text>
                        <Button
                          label="Create category"
                          variant="secondary"
                          disabled={isDeleting || deletion.retryRequired}
                          onPress={() => setPage({ name: "form" })}
                        />
                      </>
                    )}
                  </>
                )}
                <FieldError message={deletion.error} />
                {deletion.preview ? (
                  <Button
                    label={
                      isDeleting
                        ? "Deleting category…"
                        : deletion.retryRequired
                          ? "Retry deletion"
                          : "Delete category"
                    }
                    disabled={
                      isDeleting ||
                      (!deletion.retryRequired &&
                        needsReplacement &&
                        !replacement)
                    }
                    onPress={() =>
                      void confirmDeletion(categoryBeingDeleted.id)
                    }
                  />
                ) : (
                  isDeleting && (
                    <Text
                      accessibilityLiveRegion="polite"
                      className="font-body text-body text-muted"
                    >
                      Checking active recurrences…
                    </Text>
                  )
                )}
                <Button
                  label="Cancel"
                  variant="secondary"
                  disabled={isDeleting || deletion.retryRequired}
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
