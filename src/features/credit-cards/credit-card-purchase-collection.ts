import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import type {
  CreditCardPurchase,
  CreditCardPurchaseRecord,
} from "./credit-card-purchase";

export function createCreditCardPurchaseCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<CreditCardPurchaseRecord, string>({
      id: "credit-card-purchases",
      getKey: (purchase) => purchase.id,
      persistence,
      schemaVersion: 1,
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

export async function saveCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  purchase: CreditCardPurchase,
) {
  await preloadRecoverableCollection(purchases);
  if (purchases.has(purchase.id)) return;

  await purchases.insert(purchase, { optimistic: false }).when("settled");
}
