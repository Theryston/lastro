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
  CreditCardPurchaseInput,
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
  return updateOneOffCreditCardPurchase(purchases, id, { category });
}

export function updateOneOffCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  id: string,
  changes: Partial<Omit<CreditCardPurchaseInput, "cardId">>,
) {
  const categories = purchases.utils.getCategories();
  const update = () =>
    runCollectionCommand(purchases, async () => {
      await purchases
        .update(id, { optimistic: false }, (purchase) => {
          if (purchase.recurrenceCharge) {
            throw new Error(
              "Use the recurring charge detail to manage this purchase.",
            );
          }
          if ("category" in changes && changes.category !== purchase.category) {
            requireActiveCategory(categories, changes.category);
            purchase.category = changes.category;
          }
          purchase.amountInCents =
            changes.amountInCents ?? purchase.amountInCents;
          purchase.description = changes.description ?? purchase.description;
          purchase.purchaseDate = changes.purchaseDate ?? purchase.purchaseDate;
        })
        .when("settled");
    });

  return runCategoryCommand(categories, update);
}

export function deleteOneOffCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  id: string,
) {
  return runCollectionCommand(purchases, async () => {
    const purchase = purchases.get(id);
    if (!purchase) return;
    if (purchase.recurrenceCharge) {
      throw new Error(
        "Use the recurring charge detail to remove this purchase.",
      );
    }
    await purchases.delete(id, { optimistic: false }).when("settled");
  });
}
