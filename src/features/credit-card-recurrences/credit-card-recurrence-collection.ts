import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import {
  RecurrenceDateError,
  validateRecurrenceTerms,
} from "../../shared/finance/recurrence-terms";
import { getAppPersistence } from "../../shared/persistence/local-database";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import {
  getCategoryCollectionForPersistence,
  requireActiveCategory,
  runCategoryRecurrenceCommand,
  type CategoryCollection,
} from "../categories/category-collection";
import {
  getCreditCardCollection,
  type CreditCardCollection,
} from "../credit-cards/credit-card-collection";
import {
  getCreditCardPurchaseCollection,
  saveRecurringCreditCardPurchase,
  type CreditCardPurchaseCollection,
} from "../credit-cards/credit-card-purchase-collection";
import {
  getCreditCardRecurrenceCharge,
  getCreditCardRecurrencePurchase,
  type CreditCardRecurrence,
  type CreditCardRecurrenceCharge,
  type CreditCardRecurrenceInput,
} from "./credit-card-recurrence";
import { getCreditCardFirstChargeDateError } from "./credit-card-recurrence-entry";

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
  return runCategoryRecurrenceCommand(recurrences, async (categories) => {
    if (!isLocalDateKey(today)) throw new Error("Enter a valid date.");

    let recurrence: CreditCardRecurrence | undefined = recurrences.get(id);
    if (!recurrence) {
      await cards.preload();
      const card = cards.get(input.cardId);
      if (!card) {
        throw new Error("Enter valid fixed cost details.");
      }
      validateRecurrenceTerms(input);
      const dateError = getCreditCardFirstChargeDateError(
        card,
        input.firstScheduledDate,
        today,
      );
      if (dateError) throw new RecurrenceDateError(dateError);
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
}

export function postCreditCardRecurrenceCharge(
  purchases: CreditCardPurchaseCollection,
  charge: CreditCardRecurrenceCharge & { status: "expected" },
) {
  return saveRecurringCreditCardPurchase(
    purchases,
    getCreditCardRecurrencePurchase(charge),
  );
}
