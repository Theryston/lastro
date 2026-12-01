import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getActiveCategories, resolveCategory } from "./category";
import {
  createCategory,
  getCategoryCollectionForPersistence,
} from "./category-collection";

const expectedStarterCatalog = [
  "Groceries:bag",
  "Health:heart",
  "Housing:home",
  "Income:briefcase",
  "Insurance:shield",
  "Internet and phone:wifi",
  "Physical activity:dumbbell",
  "Subscriptions:music",
  "Transfers:transfer",
  "Transport:bus",
];

export function testStarterCategoryCatalogReopen() {
  return testCollectionReopen(
    "lastro-starter-categories-test",
    getCategoryCollectionForPersistence,
    (collection) => Promise.resolve(verifyStarterCatalog(collection)),
    verifyStarterCatalog,
  );
}

function verifyStarterCatalog(
  collection: ReturnType<typeof getCategoryCollectionForPersistence>,
) {
  const catalog = getActiveCategories(collection.toArray).map(
    ({ name, icon }) => `${name}:${icon}`,
  );
  if (JSON.stringify(catalog) !== JSON.stringify(expectedStarterCatalog)) {
    throw new Error(`Unexpected starter catalog: ${catalog.join(", ")}.`);
  }
}

export function testCustomCategoryCatalogReopen() {
  let customId: string;
  return testCollectionReopen(
    "lastro-custom-categories-test",
    getCategoryCollectionForPersistence,
    async (categories) => {
      const created = await createCategory(categories, { name: "  Bonus  " });
      if (!("category" in created))
        throw new Error("A valid category could not be created.");
      customId = created.category.id;

      const [duplicate, blank] = await Promise.all([
        createCategory(categories, { name: "  bONUS ", icon: "gift" }),
        createCategory(categories, { name: "   " }),
      ]);
      if (!("error" in duplicate) || !("error" in blank)) {
        throw new Error("A duplicate or blank category was accepted.");
      }
    },
    (categories) => {
      const custom = resolveCategory(categories.toArray, customId);
      if (custom?.name !== "Bonus" || custom.icon !== "tag") {
        throw new Error(
          "The trimmed category and default tag were not recovered.",
        );
      }
      const activeNames = getActiveCategories(categories.toArray).map(
        ({ name }) => name,
      );
      if (activeNames.length !== 11 || activeNames[0] !== "Bonus") {
        throw new Error(
          "The new category is missing from the sorted active catalog.",
        );
      }
    },
  );
}
