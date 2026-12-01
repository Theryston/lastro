import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import type { BankAccount } from "./bank-account";

export function createBankAccountCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<BankAccount, string>({
      id: "bank-accounts",
      getKey: (account) => account.id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

let bankAccountCollection:
  Promise<ReturnType<typeof createBankAccountCollection>> | undefined;

export function getBankAccountCollection() {
  bankAccountCollection ??= getAppPersistence()
    .then(createBankAccountCollection)
    .catch((error: unknown) => {
      bankAccountCollection = undefined;
      throw error;
    });

  return bankAccountCollection;
}

export class BankAccountNameRequiredError extends Error {}

export async function registerBankAccount(
  { name, type }: Pick<BankAccount, "name" | "type">,
  collection?: ReturnType<typeof createBankAccountCollection>,
) {
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new BankAccountNameRequiredError("Enter an account name.");
  }

  const accounts = collection ?? (await getBankAccountCollection());

  return runCollectionCommand(accounts, async () => {
    const lastRegistrationOrder = accounts.toArray.reduce(
      (latest, account) => Math.max(latest, account.registrationOrder),
      0,
    );

    await accounts
      .insert(
        {
          id: randomUUID(),
          name: trimmedName,
          type,
          registrationOrder: lastRegistrationOrder + 1,
        },
        { optimistic: false },
      )
      .when("settled");
  });
}
