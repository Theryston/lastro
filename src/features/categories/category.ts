import type { CategoryIconName } from "./category-icon";

export type CategoryId = string;

export const defaultCategoryIcon: CategoryIconName = "tag";

export type Category = {
  id: CategoryId;
  name: string;
  icon: CategoryIconName;
  deletedAt?: string;
};

export function getActiveCategories(categories: readonly Category[]) {
  return categories
    .filter((category) => !category.deletedAt)
    .sort((first, second) => first.name.localeCompare(second.name, "en"));
}

export function resolveCategory(
  categories: readonly Category[],
  id: CategoryId | undefined,
) {
  return categories.find((category) => category.id === id);
}
