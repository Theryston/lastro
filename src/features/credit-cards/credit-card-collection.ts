import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";

import { getAppPersistence } from "../../shared/persistence/local-database";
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

export async function registerCreditCard(values: CreditCardRegistration) {
  const details = parseCreditCardRegistration(values);
  const cards = await getCreditCardCollection();
  await cards.preload();

  const lastRegistrationOrder = cards.toArray.reduce(
    (latest, card) => Math.max(latest, card.registrationOrder),
    0,
  );
  const id = randomUUID();

  await cards
    .insert({
      ...details,
      id,
      registrationOrder: lastRegistrationOrder + 1,
    })
    .when("settled");
  return id;
}
