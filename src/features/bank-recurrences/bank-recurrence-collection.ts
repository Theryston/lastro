import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { validateRecurrenceTerms } from "../../shared/finance/recurrence-terms";
import { getAppPersistence } from "../../shared/persistence/local-database";
import type { CategoryId } from "../categories/category";
import {
  getCategoryCollectionForPersistence,
  requireActiveCategory,
  runCategoryRecurrenceCommand,
  type CategoryCollection,
} from "../categories/category-collection";
import type { BankRecurrence, BankRecurrenceInput } from "./bank-recurrence";

type BankRecurrenceUtils = {
  getCategories: () => CategoryCollection;
};

export function createBankRecurrenceCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<
      BankRecurrence,
      string,
      never,
      BankRecurrenceUtils
    >({
      id: "bank-recurrences",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
      utils: {
        getCategories: () => getCategoryCollectionForPersistence(persistence),
      },
    }),
  );
}

export type BankRecurrenceCollection = ReturnType<
  typeof createBankRecurrenceCollection
>;

let bankRecurrenceCollection: Promise<BankRecurrenceCollection> | undefined;

export function getBankRecurrenceCollection() {
  bankRecurrenceCollection ??= getAppPersistence()
    .then(createBankRecurrenceCollection)
    .catch((error: unknown) => {
      bankRecurrenceCollection = undefined;
      throw error;
    });

  return bankRecurrenceCollection;
}

export async function registerBankRecurrence(
  recurrences: BankRecurrenceCollection,
  id: string,
  recurrence: BankRecurrenceInput,
) {
  if (!recurrence.accountId) throw new Error("Enter valid fixed cost details.");
  validateRecurrenceTerms(recurrence);

  return runCategoryRecurrenceCommand(recurrences, async (categories) => {
    requireActiveCategory(categories, recurrence.category);
    await recurrences
      .insert({ ...recurrence, id }, { optimistic: false })
      .when("settled");
  });
}

export function changeBankRecurrenceCategory(
  recurrences: BankRecurrenceCollection,
  id: string,
  category: CategoryId | undefined,
) {
  return runCategoryRecurrenceCommand(recurrences, (categories) => {
    requireActiveCategory(categories, category);
    return writeBankRecurrenceCategory(recurrences, id, category);
  });
}

// Call inside the recurrence queue after validating the category assignment.
export async function writeBankRecurrenceCategory(
  recurrences: BankRecurrenceCollection,
  id: string,
  category: CategoryId | undefined,
) {
  const recurrence = recurrences.get(id);
  if (!recurrence) {
    throw new Error("This recurrence could not be found.");
  }
  if (recurrence.endedOn) {
    throw new Error("This recurrence has ended.");
  }
  if (category === recurrence.category) return;

  await recurrences
    .update(id, { optimistic: false }, (draft) => {
      draft.category = category;
    })
    .when("settled");
}

export function endBankRecurrence(
  recurrences: BankRecurrenceCollection,
  id: string,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
    if (recurrence.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
    if (recurrence.endedOn) return;
    if (!isLocalDateKey(today)) {
      throw new Error("Enter a valid end date.");
    }

    await recurrences
      .update(id, { optimistic: false }, (draft) => {
        draft.endedOn = today;
      })
      .when("settled");
  });
}
