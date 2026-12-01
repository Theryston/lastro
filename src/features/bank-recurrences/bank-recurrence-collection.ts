import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import {
  isExpenseCategory,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";
import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { validateRecurrenceTerms } from "../../shared/finance/recurrence-terms";
import { getAppPersistence } from "../../shared/persistence/local-database";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import type { BankRecurrence, BankRecurrenceInput } from "./bank-recurrence";

export function createBankRecurrenceCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<BankRecurrence, string>({
      id: "bank-recurrences",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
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
  today = getLocalDateKey(),
) {
  if (!recurrence.accountId) throw new Error("Enter valid fixed cost details.");
  validateRecurrenceTerms(recurrence, today);

  await recurrences.preload();
  await recurrences
    .insert({ ...recurrence, id }, { optimistic: false })
    .when("settled");
}

export function changeBankRecurrenceCategory(
  recurrences: BankRecurrenceCollection,
  id: string,
  category: ExpenseCategory,
) {
  return runCollectionCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
    if (recurrence.endedOn) {
      throw new Error("This recurrence has ended.");
    }
    if (!isExpenseCategory(category)) {
      throw new Error("Select a valid category.");
    }
    if (category === recurrence.category) return;

    await recurrences
      .update(id, { optimistic: false }, (draft) => {
        draft.category = category;
      })
      .when("settled");
  });
}

export function endBankRecurrence(
  recurrences: BankRecurrenceCollection,
  id: string,
  today = getLocalDateKey(),
) {
  return runCollectionCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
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
