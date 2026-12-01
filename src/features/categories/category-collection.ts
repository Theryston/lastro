import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";

import type { openLocalDatabase } from "../../shared/persistence/local-database";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  defaultCategoryIcon,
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
type CreateCategoryResult = { category: Category } | { error: string };

export function createCategory(
  collection: CategoryCollection,
  { name, icon = defaultCategoryIcon }: CategoryInput,
): Promise<CreateCategoryResult> {
  return runCollectionCommand(collection, async () => {
    const trimmedName = name.trim();
    if (!trimmedName) return { error: "Enter a category name." };

    const normalizedName = trimmedName.toLowerCase();
    if (
      collection.toArray.some(
        (category) =>
          !category.deletedAt && category.name.toLowerCase() === normalizedName,
      )
    ) {
      return { error: "A category with this name already exists." };
    }

    const category = { id: randomUUID(), name: trimmedName, icon };
    await collection.insert(category, { optimistic: false }).when("settled");
    return { category };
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
  if (categoryId === undefined) return apply();

  return runCollectionCommand(collection, () => {
    requireActiveCategory(collection, categoryId);
    return apply();
  });
}
