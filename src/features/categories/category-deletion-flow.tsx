import { useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { FieldError } from "../../shared/ui/select-field";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import type { Category, CategoryId } from "./category";
import {
  deleteCategory,
  getCategoryDeletionPreview,
  getCategoryDeletionStorage,
  type CategoryDeletionPreview,
} from "./category-deletion";
import { CategoryIcon } from "./category-icon";
import { CategoryRow } from "./category-row";

type DeletionState = {
  category: Category;
  preview?: CategoryDeletionPreview;
  replacementId?: CategoryId;
  choosingReplacement?: boolean;
  retryRequired?: boolean;
  error?: string;
};

export function useCategoryDeletion(
  categories: readonly Category[],
  onDeleted: (id: CategoryId) => void,
) {
  const busy = useRef(false);
  const [isWorking, setIsWorking] = useState(false);
  const [state, setState] = useState<DeletionState>();

  const replacementChoices = state
    ? categories.filter(({ id }) => id !== state.category.id)
    : [];
  const replacement = replacementChoices.find(
    ({ id }) => id === state?.replacementId,
  );
  const affectedCount = state?.preview?.affectedCount ?? 0;

  function handleBack() {
    if (!state) return false;
    if (!busy.current && !state.retryRequired) {
      if (state.choosingReplacement) {
        setState({ ...state, choosingReplacement: false });
      } else {
        setState(undefined);
      }
    }
    return true;
  }

  async function request(category: Category) {
    if (busy.current) return;

    Keyboard.dismiss();
    setState({ category });
    busy.current = true;
    setIsWorking(true);
    try {
      const storage = await getCategoryDeletionStorage();
      const preview = await getCategoryDeletionPreview(storage, category.id);
      setState(
        preview
          ? { category, preview }
          : { category, error: "This category is no longer available." },
      );
    } catch (error: unknown) {
      console.error(
        "Lastro could not check the category before deletion.",
        error,
      );
      setState({
        category,
        error: "Could not check the category. Go back and try again.",
      });
    } finally {
      busy.current = false;
      setIsWorking(false);
    }
  }

  async function confirm() {
    if (busy.current || !state?.preview) return;
    const { category } = state;

    busy.current = true;
    setIsWorking(true);
    setState({ ...state, error: undefined });
    try {
      const storage = await getCategoryDeletionStorage();
      const result = await deleteCategory(storage, category.id, {
        impact: state.preview.impact,
        replacementId: affectedCount > 0 ? replacement?.id : undefined,
      });
      switch (result.status) {
        case "deleted":
          setState(undefined);
          onDeleted(category.id);
          break;
        case "confirmation-changed":
          setState({
            category,
            preview: result,
            replacementId: replacement?.id,
            error:
              "The affected recurrences changed. Review the deletion again.",
          });
          break;
        case "invalid-replacement":
        case "replacement-required":
          setState({
            category,
            preview: result,
            error: "Choose an available replacement category.",
          });
          break;
        case "unavailable":
          setState({
            category,
            error: "This category is no longer available.",
          });
          break;
        case "retry-required":
          console.error(
            "Lastro could not finish deleting the category.",
            result.error,
          );
          setState({
            ...state,
            retryRequired: true,
            error: "Could not finish the deletion. Try again to complete it.",
          });
          break;
      }
    } catch (error: unknown) {
      console.error("Lastro could not delete the category.", error);
      setState({
        ...state,
        error: "Could not delete the category. Try again.",
      });
    } finally {
      busy.current = false;
      setIsWorking(false);
    }
  }

  function chooseReplacement() {
    if (!state || busy.current || state.retryRequired) return;
    setState({ ...state, choosingReplacement: true });
  }

  function selectReplacement(replacementId: CategoryId) {
    if (!state) return;
    setState({
      ...state,
      replacementId,
      choosingReplacement: false,
      error: undefined,
    });
  }

  return {
    request,
    handleBack,
    page: state && {
      ...state,
      affectedCount,
      replacementChoices,
      replacement,
      isWorking,
      confirm,
      chooseReplacement,
      selectReplacement,
    },
  };
}

export function CategoryDeletionPages({
  page,
  onBack,
  onCreateReplacement,
}: {
  page: NonNullable<ReturnType<typeof useCategoryDeletion>["page"]>;
  onBack: () => void;
  onCreateReplacement: () => void;
}) {
  const {
    category,
    preview,
    replacementChoices,
    replacement,
    replacementId,
    choosingReplacement,
    affectedCount,
    retryRequired,
    error,
    isWorking,
    confirm,
    chooseReplacement,
    selectReplacement,
  } = page;

  if (choosingReplacement) {
    return (
      <TransactionPage onBack={onBack}>
        {replacementChoices.length > 0 ? (
          replacementChoices.map((option) => (
            <CategoryRow
              key={option.id}
              category={option}
              selected={option.id === replacementId}
              onPress={() => selectReplacement(option.id)}
            />
          ))
        ) : (
          <Card>
            <Text
              accessibilityLiveRegion="polite"
              className="font-body text-body text-muted"
            >
              No replacement categories available.
            </Text>
          </Card>
        )}
      </TransactionPage>
    );
  }

  const backDisabled = isWorking || retryRequired;
  return (
    <TransactionPage onBack={onBack} backDisabled={backDisabled}>
      <Card>
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            <View className="size-[38px] items-center justify-center rounded-field bg-mint">
              <CategoryIcon icon={category.icon} />
            </View>
            <Text
              accessibilityRole="header"
              className="shrink font-strong text-section text-ink"
            >
              {category.name}
            </Text>
          </View>
          <Text className="font-body text-body text-ink">
            This category will be removed from the category list. Your history
            will keep its name and icon.
          </Text>
        </View>
      </Card>
      {affectedCount > 0 && (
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
                disabled={backDisabled}
                onPress={chooseReplacement}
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
                disabled={backDisabled}
                onPress={onCreateReplacement}
              />
            </>
          )}
        </>
      )}
      <FieldError message={error} />
      {preview ? (
        <Button
          label={
            isWorking
              ? "Deleting category…"
              : retryRequired
                ? "Retry deletion"
                : "Delete category"
          }
          variant="destructive"
          disabled={
            isWorking || (!retryRequired && affectedCount > 0 && !replacement)
          }
          onPress={() => void confirm()}
        />
      ) : (
        isWorking && (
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
        disabled={backDisabled}
        onPress={onBack}
      />
    </TransactionPage>
  );
}
