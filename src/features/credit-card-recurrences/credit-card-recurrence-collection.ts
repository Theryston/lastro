import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { isExpenseCategory } from "../../shared/finance/expense-category";
import {
  getLocalDateKey,
  isLocalDateKey,
  isLocalDateOnOrAfter,
} from "../../shared/finance/local-date";
import { isRecurrenceFrequency } from "../../shared/finance/recurrence-calendar";
import { getAppPersistence } from "../../shared/persistence/local-database";
import {
  getCreditCardCollection,
  type CreditCardCollection,
} from "../credit-cards/credit-card-collection";
import { getCreditCardRecurrencePurchaseId } from "../credit-cards/credit-card-purchase";
import {
  getCreditCardPurchaseCollection,
  saveCreditCardPurchase,
  type CreditCardPurchaseCollection,
} from "../credit-cards/credit-card-purchase-collection";
import {
  getCreditCardRecurrenceCharge,
  type CreditCardRecurrence,
  type CreditCardRecurrenceCharge,
  type CreditCardRecurrenceInput,
} from "./credit-card-recurrence";

export function createCreditCardRecurrenceCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<CreditCardRecurrence, string>({
      id: "credit-card-recurrences",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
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

const pendingCommands = new WeakMap<
  CreditCardRecurrenceCollection,
  Promise<void>
>();

export function runCreditCardRecurrenceCommand<Result>(
  recurrences: CreditCardRecurrenceCollection,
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

export class CreditCardRecurrenceDateError extends Error {
  constructor() {
    super("The first charge date must be today or later.");
  }
}

export function registerCreditCardRecurrence(
  { recurrences, purchases, cards }: CreditCardRecurrenceStorage,
  id: string,
  input: CreditCardRecurrenceInput,
  today = getLocalDateKey(),
) {
  return runCreditCardRecurrenceCommand(recurrences, async () => {
    if (!isLocalDateKey(today)) throw new Error("Enter a valid date.");

    let recurrence: CreditCardRecurrence | undefined = recurrences.get(id);
    if (!recurrence) {
      await cards.preload();
      if (
        !cards.has(input.cardId) ||
        !input.description.trim() ||
        !Number.isSafeInteger(input.amountInCents) ||
        input.amountInCents <= 0 ||
        !isExpenseCategory(input.category) ||
        !isRecurrenceFrequency(input.frequency)
      ) {
        throw new Error("Enter valid fixed cost details.");
      }

      if (!isLocalDateOnOrAfter(input.firstScheduledDate, today)) {
        throw new CreditCardRecurrenceDateError();
      }

      recurrence = { ...input, id, description: input.description.trim() };
      await recurrences
        .insert(recurrence, { optimistic: false })
        .when("settled");
    }

    const { firstScheduledDate } = recurrence;
    if (firstScheduledDate > today) return;
    await purchases.preload();
    const charge = getCreditCardRecurrenceCharge(
      recurrence,
      firstScheduledDate,
      purchases.toArray,
    );
    if (charge?.status === "expected") {
      await postCreditCardRecurrenceCharge(purchases, charge);
    }
  });
}

export function postCreditCardRecurrenceCharge(
  purchases: CreditCardPurchaseCollection,
  charge: CreditCardRecurrenceCharge & { status: "expected" },
) {
  const {
    recurrenceId,
    scheduledDate,
    cardId,
    description,
    category,
    amountInCents,
  } = charge;
  const recurrenceCharge = { recurrenceId, scheduledDate };
  return saveCreditCardPurchase(purchases, {
    id: getCreditCardRecurrencePurchaseId(recurrenceCharge),
    recurrenceCharge,
    purchaseDate: scheduledDate,
    cardId,
    description,
    category,
    amountInCents,
  });
}
