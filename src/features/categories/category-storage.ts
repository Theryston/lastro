import { getAppPersistence } from "../../shared/persistence/local-database";
import { useCollectionItems } from "../../shared/persistence/use-registered-items";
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
