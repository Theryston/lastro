import { createExpoSQLitePersistence } from "@tanstack/expo-db-sqlite-persistence";
import type { SQLiteDatabase } from "expo-sqlite";

import { defaultCategoryIcon, type Category } from "./category";
import { createCategoryCollection } from "./category-collection";

const starterCategories: Category[] = [
  { id: "groceries", name: "Groceries", icon: "bag" },
  { id: "housing", name: "Housing", icon: "home" },
  { id: "internet-and-phone", name: "Internet and phone", icon: "wifi" },
  { id: "subscriptions", name: "Subscriptions", icon: "music" },
  { id: "health", name: "Health", icon: "heart" },
  { id: "physical-activity", name: "Physical activity", icon: "dumbbell" },
  { id: "income", name: "Income", icon: "briefcase" },
  { id: "transfers", name: "Transfers", icon: "transfer" },
  { id: "insurance", name: "Insurance", icon: "shield" },
  { id: "transport", name: "Transport", icon: "bus" },
];

const legacyCollectionIds = [
  "bank-transactions",
  "credit-card-purchases",
  "bank-recurrences",
  "bank-recurrence-skips",
  "credit-card-recurrences",
] as const;

function hasOtherCategory(value: unknown) {
  return (
    typeof value === "object" &&
    value !== null &&
    "category" in value &&
    value.category === "other"
  );
}

async function legacyRecordsUseOther(
  persistence: ReturnType<typeof createExpoSQLitePersistence>,
) {
  for (const collectionId of legacyCollectionIds) {
    const rows = await persistence.adapter.loadSubset(
      { kind: "eager", collectionId },
      {},
    );
    if (
      rows.some(
        ({ value }) =>
          hasOtherCategory(value) ||
          (Array.isArray(value.categoryHistory) &&
            value.categoryHistory.some(hasOtherCategory)),
      )
    ) {
      return true;
    }
  }
  return false;
}

export async function initializeCategoryCatalog(
  transaction: SQLiteDatabase,
  previousVersion: number,
) {
  // Use the migration transaction for the catalog and its version marker.
  const persistence = createExpoSQLitePersistence({
    database: {
      execAsync: transaction.execAsync.bind(transaction),
      getAllAsync: transaction.getAllAsync.bind(transaction),
      runAsync: transaction.runAsync.bind(transaction),
      withExclusiveTransactionAsync: (operation) => operation(transaction),
    },
  });

  const categories = [...starterCategories];
  if (previousVersion > 0 && (await legacyRecordsUseOther(persistence))) {
    categories.push({ id: "other", name: "Other", icon: defaultCategoryIcon });
  }

  const catalog = createCategoryCollection(persistence);
  try {
    await catalog.preload();
    await catalog.insert(categories, { optimistic: false }).when("settled");
  } finally {
    await catalog.cleanup();
  }
}
