import { getAppPersistence } from "../../shared/persistence/local-database";
import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import {
  findPendingCategoryDeletion,
  resolveCategory,
  type CategoryId,
} from "./category";
import { getCategoryCollectionForPersistence } from "./category-collection";

export async function getCategoryCollection() {
  return getCategoryCollectionForPersistence(await getAppPersistence());
}

export function useCategories() {
  return useCollectionItems(
    getCategoryCollection,
    "Lastro could not load categories.",
  );
}

export function useCategoryResolver() {
  const state = useCategories();
  return (id: CategoryId | undefined) =>
    state.status === "ready" ? resolveCategory(state.items, id) : undefined;
}

export function useCategoryDeletionPending() {
  const state = useCategories();
  return (
    state.status === "ready" &&
    Boolean(findPendingCategoryDeletion(state.items))
  );
}
