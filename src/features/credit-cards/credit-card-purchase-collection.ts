import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import type { CategoryId } from "../categories/category";
import {
  getCategoryCollectionForPersistence,
  requireActiveCategory,
  runCategoryAssignment,
  runCategoryCommand,
  type CategoryCollection,
} from "../categories/category-collection";
import type {
  CreditCardPurchase,
  CreditCardPurchaseRecord,
  OneOffCreditCardPurchase,
  RecurringCreditCardPurchase,
} from "./credit-card-purchase";

type CreditCardPurchaseUtils = {
  getCategories: () => CategoryCollection;
};

export function createCreditCardPurchaseCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<
      CreditCardPurchaseRecord,
      string,
      never,
      CreditCardPurchaseUtils
    >({
      id: "credit-card-purchases",
      getKey: (purchase) => purchase.id,
      persistence,
      schemaVersion: 1,
      utils: {
        getCategories: () => getCategoryCollectionForPersistence(persistence),
      },
    }),
  );
}

export type CreditCardPurchaseCollection = ReturnType<
  typeof createCreditCardPurchaseCollection
>;

let purchaseCollection: Promise<CreditCardPurchaseCollection> | undefined;
export function getCreditCardPurchaseCollection() {
  purchaseCollection ??= getAppPersistence()
    .then(createCreditCardPurchaseCollection)
    .catch((error: unknown) => {
      purchaseCollection = undefined;
      throw error;
    });

  return purchaseCollection;
}

function insertCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  purchase: CreditCardPurchase,
) {
  return runCollectionCommand(purchases, async () => {
    if (purchases.has(purchase.id)) return;

    await purchases.insert(purchase, { optimistic: false }).when("settled");
  });
}

export function saveOneOffCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  purchase: OneOffCreditCardPurchase,
) {
  return runCategoryAssignment(
    purchases.utils.getCategories(),
    purchase.category,
    () => insertCreditCardPurchase(purchases, purchase),
  );
}

export function saveRecurringCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  purchase: RecurringCreditCardPurchase,
) {
  return insertCreditCardPurchase(purchases, purchase);
}

export function updateOneOffCreditCardPurchaseCategory(
  purchases: CreditCardPurchaseCollection,
  id: string,
  category: CategoryId | undefined,
) {
  const categories = purchases.utils.getCategories();
  const update = () =>
    runCollectionCommand(purchases, async () => {
      await purchases
        .update(id, { optimistic: false }, (purchase) => {
          if (purchase.recurrenceCharge) {
            throw new Error("Use the recurring purchase's category editor.");
          }
          if (category !== purchase.category) {
            requireActiveCategory(categories, category);
            purchase.category = category;
          }
        })
        .when("settled");
    });

  return runCategoryCommand(categories, update);
}
