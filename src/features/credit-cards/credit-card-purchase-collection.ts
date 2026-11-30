import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
import type { CreditCardPurchase } from "./credit-card-purchase";

export function createCreditCardPurchaseCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<CreditCardPurchase, string>({
      id: "credit-card-purchases",
      getKey: (purchase) => purchase.id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

type PurchaseCollection = ReturnType<typeof createCreditCardPurchaseCollection>;

let purchaseCollection: Promise<PurchaseCollection> | undefined;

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
  purchases: PurchaseCollection,
  purchase: CreditCardPurchase,
) {
  await purchases.preload();
  if (purchases.has(purchase.id)) return;

  await purchases.insert(purchase, { optimistic: false }).when("settled");
}
