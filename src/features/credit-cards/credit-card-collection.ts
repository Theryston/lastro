import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import type { CreditCard } from "./credit-card";
import {
  parseCreditCardRegistration,
  type CreditCardRegistration,
} from "./credit-card-registration";

export function createCreditCardCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<CreditCard, string>({
      id: "credit-cards",
      getKey: (card) => card.id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

export type CreditCardCollection = ReturnType<
  typeof createCreditCardCollection
>;

let creditCardCollection: Promise<CreditCardCollection> | undefined;

export function getCreditCardCollection() {
  creditCardCollection ??= getAppPersistence()
    .then(createCreditCardCollection)
    .catch((error: unknown) => {
      creditCardCollection = undefined;
      throw error;
    });

  return creditCardCollection;
}

export async function registerCreditCard(
  values: CreditCardRegistration,
  collection?: CreditCardCollection,
) {
  const details = parseCreditCardRegistration(values);
  const cards = collection ?? (await getCreditCardCollection());

  return runCollectionCommand(cards, async () => {
    const lastRegistrationOrder = cards.toArray.reduce(
      (latest, card) => Math.max(latest, card.registrationOrder),
      0,
    );
    const id = randomUUID();

    await cards
      .insert(
        {
          ...details,
          id,
          registrationOrder: lastRegistrationOrder + 1,
        },
        { optimistic: false },
      )
      .when("settled");
    return id;
  });
}
