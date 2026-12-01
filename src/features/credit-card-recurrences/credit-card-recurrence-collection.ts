import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { validateRecurrenceTerms } from "../../shared/finance/recurrence-terms";
import { getAppPersistence } from "../../shared/persistence/local-database";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  getCategoryCollectionForPersistence,
  requireActiveCategory,
  type CategoryCollection,
} from "../categories/category-collection";
import {
  getCreditCardCollection,
  type CreditCardCollection,
} from "../credit-cards/credit-card-collection";
import {
  getCreditCardPurchaseCollection,
  saveCreditCardPurchase,
  type CreditCardPurchaseCollection,
} from "../credit-cards/credit-card-purchase-collection";
import {
  getCreditCardRecurrenceCharge,
  getCreditCardRecurrencePurchase,
  type CreditCardRecurrence,
  type CreditCardRecurrenceCharge,
  type CreditCardRecurrenceInput,
} from "./credit-card-recurrence";

type CreditCardRecurrenceUtils = {
  getCategories: () => CategoryCollection;
};

export function createCreditCardRecurrenceCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<
      CreditCardRecurrence,
      string,
      never,
      CreditCardRecurrenceUtils
    >({
      id: "credit-card-recurrences",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
      utils: {
        getCategories: () => getCategoryCollectionForPersistence(persistence),
      },
    }),
  );
}

export type CreditCardRecurrenceCollection = ReturnType<
  typeof createCreditCardRecurrenceCollection
>;

export type CreditCardRecurrenceStorage = {
  recurrences: CreditCardRecurrenceCollection;
  purchases: CreditCardPurchaseCollection;
  cards: CreditCardCollection;
};

let recurrenceCollection: Promise<CreditCardRecurrenceCollection> | undefined;

export function getCreditCardRecurrenceCollection() {
  recurrenceCollection ??= getAppPersistence()
    .then(createCreditCardRecurrenceCollection)
    .catch((error: unknown) => {
      recurrenceCollection = undefined;
      throw error;
    });

  return recurrenceCollection;
}

export async function getCreditCardRecurrenceStorage() {
  const [recurrences, purchases, cards] = await Promise.all([
    getCreditCardRecurrenceCollection(),
    getCreditCardPurchaseCollection(),
    getCreditCardCollection(),
  ]);
  return { recurrences, purchases, cards };
}

export function registerCreditCardRecurrence(
  { recurrences, purchases, cards }: CreditCardRecurrenceStorage,
  id: string,
  input: CreditCardRecurrenceInput,
  today = getLocalDateKey(),
) {
  const categories = recurrences.utils.getCategories();
  const register = () =>
    runCollectionCommand(recurrences, async () => {
      if (!isLocalDateKey(today)) throw new Error("Enter a valid date.");

      let recurrence: CreditCardRecurrence | undefined = recurrences.get(id);
      if (!recurrence) {
        await cards.preload();
        if (!cards.has(input.cardId)) {
          throw new Error("Enter valid fixed cost details.");
        }
        validateRecurrenceTerms(input, today);
        requireActiveCategory(categories, input.category);

        recurrence = { ...input, id, description: input.description.trim() };
        await recurrences
          .insert(recurrence, { optimistic: false })
          .when("settled");
      }

      const { firstScheduledDate } = recurrence;
      if (firstScheduledDate <= today) {
        try {
          await preloadRecoverableCollection(purchases);
          const charge = getCreditCardRecurrenceCharge(
            recurrence,
            firstScheduledDate,
            purchases.toArray,
          );
          if (charge?.status === "expected") {
            await postCreditCardRecurrenceCharge(purchases, charge);
          }
        } catch {
          return { status: "first-charge-deferred" } as const;
        }
      }

      return { status: "saved" } as const;
    });
  return input.category === undefined
    ? register()
    : runCollectionCommand(categories, register);
}

export function postCreditCardRecurrenceCharge(
  purchases: CreditCardPurchaseCollection,
  charge: CreditCardRecurrenceCharge & { status: "expected" },
) {
  return saveCreditCardPurchase(
    purchases,
    getCreditCardRecurrencePurchase(charge),
  );
}
