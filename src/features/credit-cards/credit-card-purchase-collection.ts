import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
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
const pendingRecovery = new WeakMap<
  CreditCardPurchaseCollection,
  Promise<void>
>();

export function getCreditCardPurchaseCollection() {
  purchaseCollection ??= getAppPersistence()
    .then(createCreditCardPurchaseCollection)
    .catch((error: unknown) => {
      purchaseCollection = undefined;
      throw error;
    });

  return purchaseCollection;
}

export function preloadCreditCardPurchases(
  purchases: CreditCardPurchaseCollection,
) {
  const recovery = pendingRecovery.get(purchases);
  if (recovery) return recovery;
  if (purchases.status !== "crashed") return purchases.preload();

  // TanStack requires a new sync run after a persistence crash.
  const restart = purchases
    .cleanup()
    .then(() => purchases.preload())
    .finally(() => pendingRecovery.delete(purchases));
  pendingRecovery.set(purchases, restart);
  return restart;
}

export async function saveCreditCardPurchase(
  purchases: CreditCardPurchaseCollection,
  purchase: CreditCardPurchase,
) {
  await preloadCreditCardPurchases(purchases);
  if (purchases.has(purchase.id)) return;

  await purchases.insert(purchase, { optimistic: false }).when("settled");
}
