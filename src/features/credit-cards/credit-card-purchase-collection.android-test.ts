import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createCreditCardPurchaseCollection,
  saveCreditCardPurchase,
} from "./credit-card-purchase-collection";

export function testCreditCardPurchaseDatabaseReopen() {
  const purchase = {
    id: "purchase-1",
    cardId: "card-2",
    amountInCents: 10_045,
    description: "Weekly groceries",
    category: "groceries",
    purchaseDate: "2026-11-26",
  } as const;

  return testCollectionReopen(
    "lastro-credit-card-purchases-test",
    createCreditCardPurchaseCollection,
    async (purchases) => {
      if (purchases.size !== 0) {
        throw new Error(
          "The credit card purchase collection must start empty.",
        );
      }
      await saveCreditCardPurchase(purchases, purchase);
      await saveCreditCardPurchase(purchases, purchase);
    },
    (purchases) => {
      const recovered = purchases.get(purchase.id);
      if (
        purchases.size !== 1 ||
        recovered?.id !== purchase.id ||
        recovered.cardId !== purchase.cardId ||
        recovered.amountInCents !== purchase.amountInCents ||
        recovered.description !== purchase.description ||
        recovered.category !== purchase.category ||
        recovered.purchaseDate !== purchase.purchaseDate
      ) {
        throw new Error(
          "The saved purchase was not recovered after reopening.",
        );
      }
    },
  );
}
