import { randomUUID } from "expo-crypto";
import { deleteDatabaseAsync } from "expo-sqlite";

import { openLocalDatabase } from "../../shared/persistence/local-database";
import { createBankAccountCollection } from "./bank-account-collection";

export async function testBankAccountDatabaseReopen() {
  const databaseName = `lastro-bank-accounts-test-${randomUUID()}.db`;
  const expected = {
    id: "account-1",
    name: "Everyday account",
    type: "payment",
    registrationOrder: 1,
  } as const;

  async function withBankAccounts(
    check: (
      accounts: ReturnType<typeof createBankAccountCollection>,
    ) => Promise<void>,
  ) {
    const database = await openLocalDatabase(databaseName);
    try {
      const accounts = createBankAccountCollection(database.persistence);
      try {
        await accounts.preload();
        await check(accounts);
      } finally {
        await accounts.cleanup();
      }
    } finally {
      await database.close();
    }
  }

  try {
    await withBankAccounts(async (accounts) => {
      if (accounts.size !== 0) {
        throw new Error("The bank account collection must start empty.");
      }
      await accounts.insert(expected).when("settled");
    });

    await withBankAccounts(async (accounts) => {
      const recovered = accounts.get(expected.id);
      if (
        recovered?.id !== expected.id ||
        recovered.name !== expected.name ||
        recovered.type !== expected.type ||
        recovered.registrationOrder !== expected.registrationOrder
      ) {
        throw new Error(
          "The saved bank account was not recovered after reopening.",
        );
      }
    });
  } finally {
    await deleteDatabaseAsync(databaseName);
  }
}
