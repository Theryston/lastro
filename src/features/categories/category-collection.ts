import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";

import type { openLocalDatabase } from "../../shared/persistence/local-database";
import type { RecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  defaultCategoryIcon,
  findPendingCategoryDeletion,
  type Category,
  type CategoryId,
} from "./category";
import type { CategoryIconName } from "./category-icon";

type Persistence = Awaited<ReturnType<typeof openLocalDatabase>>["persistence"];

export function createCategoryCollection(persistence: Persistence) {
  return createCollection(
    persistedCollectionOptions<Category, string>({
      id: "categories",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

export type CategoryCollection = ReturnType<typeof createCategoryCollection>;

export function getPendingCategoryDeletion(collection: CategoryCollection) {
  return findPendingCategoryDeletion(collection.toArray);
}

export function runCategoryCommand<Result>(
  collection: CategoryCollection,
  operation: () => Promise<Result>,
) {
  return runCollectionCommand(collection, () => {
    if (getPendingCategoryDeletion(collection)) {
      throw new Error("Finish the pending category deletion first.");
    }
    return operation();
  });
}

export function runCategoryRecurrenceCommand<Result>(
  recurrenceCollection: RecoverableCollection & {
    utils: { getCategories: () => CategoryCollection };
  },
  operation: (categories: CategoryCollection) => Promise<Result>,
) {
  const categories = recurrenceCollection.utils.getCategories();
  return runCategoryCommand(categories, () =>
    runCollectionCommand(recurrenceCollection, () => operation(categories)),
  );
}

const collections = new WeakMap<Persistence, CategoryCollection>();

export function getCategoryCollectionForPersistence(persistence: Persistence) {
  let collection = collections.get(persistence);
  if (!collection) {
    collection = createCategoryCollection(persistence);
    collections.set(persistence, collection);
  }
  return collection;
}

type CategoryInput = { name: string; icon?: CategoryIconName };
type SaveCategoryResult = { category: Category } | { error: string };

function categoryNameError(
  collection: CategoryCollection,
  trimmedName: string,
  id?: CategoryId,
) {
  if (!trimmedName) return "Enter a category name.";

  const normalizedName = trimmedName.toLowerCase();
  if (
    collection.toArray.some(
      (category) =>
        category.id !== id &&
        !category.deletedAt &&
        category.name.trim().toLowerCase() === normalizedName,
    )
  ) {
    return "A category with this name already exists.";
  }
}

export function createCategory(
  collection: CategoryCollection,
  { name, icon = defaultCategoryIcon }: CategoryInput,
): Promise<SaveCategoryResult> {
  return runCategoryCommand(collection, async () => {
    const trimmedName = name.trim();
    const error = categoryNameError(collection, trimmedName);
    if (error) return { error };

    const category = { id: randomUUID(), name: trimmedName, icon };
    await collection.insert(category, { optimistic: false }).when("settled");
    return { category };
  });
}

export function updateCategory(
  collection: CategoryCollection,
  id: CategoryId,
  { name, icon }: Pick<Category, "name" | "icon">,
): Promise<SaveCategoryResult> {
  return runCategoryCommand(collection, async () => {
    const current = collection.get(id);
    if (!current || current.deletedAt) {
      return { error: "This category is no longer available." };
    }

    const trimmedName = name.trim();
    const error = categoryNameError(collection, trimmedName, id);
    if (error) return { error };

    await collection
      .update(id, { optimistic: false }, (category) => {
        category.name = trimmedName;
        category.icon = icon;
      })
      .when("settled");
    return { category: { ...current, name: trimmedName, icon } };
  });
}

export function requireActiveCategory(
  collection: CategoryCollection,
  categoryId: CategoryId | undefined,
) {
  if (categoryId === undefined) return;

  const category = collection.get(categoryId);
  if (!category || category.deletedAt) {
    throw new Error("Select an active category.");
  }
}

export function runCategoryAssignment<Result>(
  collection: CategoryCollection,
  categoryId: CategoryId | undefined,
  apply: () => Promise<Result>,
) {
  return runCategoryCommand(collection, () => {
    requireActiveCategory(collection, categoryId);
    return apply();
  });
}
