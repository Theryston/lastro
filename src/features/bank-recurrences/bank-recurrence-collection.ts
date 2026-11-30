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
import { getAppPersistence } from "../../shared/persistence/local-database";
import {
  isBankRecurrenceFrequency,
  type BankRecurrence,
  type BankRecurrenceInput,
} from "./bank-recurrence";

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

const pendingCommands = new WeakMap<BankRecurrenceCollection, Promise<void>>();

export function runBankRecurrenceCommand<Result>(
  recurrences: BankRecurrenceCollection,
  operation: () => Promise<Result>,
) {
  const command = (pendingCommands.get(recurrences) ?? Promise.resolve()).then(
    async () => {
      await recurrences.preload();
      return operation();
    },
  );
  pendingCommands.set(
    recurrences,
    command.then(
      () => {},
      () => {},
    ),
  );
  return command;
}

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
  if (
    !recurrence.accountId ||
    !recurrence.description.trim() ||
    !Number.isSafeInteger(recurrence.amountInCents) ||
    recurrence.amountInCents <= 0 ||
    !isExpenseCategory(recurrence.category) ||
    !isBankRecurrenceFrequency(recurrence.frequency) ||
    !isLocalDateKey(recurrence.firstScheduledDate) ||
    recurrence.firstScheduledDate < today
  ) {
    throw new Error("Enter valid fixed cost details.");
  }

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
  return runBankRecurrenceCommand(recurrences, async () => {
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
  return runBankRecurrenceCommand(recurrences, async () => {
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
