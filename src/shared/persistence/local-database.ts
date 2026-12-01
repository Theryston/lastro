import { createExpoSQLitePersistence } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";
import { openDatabaseAsync } from "expo-sqlite";

const migrations: readonly { version: number; sql?: string }[] = [
  { version: 1 },
  // Statement payment debits extend bank transaction JSON without changing existing rows.
  { version: 2 },
  // Pending statement payment attempts use a separate persisted collection.
  { version: 3 },
];

function ensureSecureUuidAvailable() {
  // TanStack DB needs secure UUIDs on Android runtimes without Web Crypto.
  if (!globalThis.crypto) {
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      writable: true,
      value: { randomUUID },
    });
  } else if (
    !globalThis.crypto.randomUUID &&
    !globalThis.crypto.getRandomValues
  ) {
    Object.assign(globalThis.crypto, { randomUUID });
  }
}

export async function openLocalDatabase(databaseName: string) {
  ensureSecureUuidAvailable();
  const database = await openDatabaseAsync(databaseName, {
    useNewConnection: true,
  });

  try {
    await database.withExclusiveTransactionAsync(async (transaction) => {
      const version = await transaction.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version",
      );
      const currentVersion = version?.user_version ?? 0;

      for (const migration of migrations) {
        if (migration.version <= currentVersion) {
          continue;
        }
        if (migration.sql) {
          await transaction.execAsync(migration.sql);
        }
        await transaction.execAsync(
          `PRAGMA user_version = ${migration.version}`,
        );
      }
    });

    return {
      persistence: createExpoSQLitePersistence({ database }),
      close: () => database.closeAsync(),
    };
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}

let appPersistence:
  Promise<ReturnType<typeof createExpoSQLitePersistence>> | undefined;

export function getAppPersistence() {
  appPersistence ??= openLocalDatabase("lastro.db")
    .then(({ persistence }) => persistence)
    .catch((error: unknown) => {
      appPersistence = undefined;
      throw error;
    });

  return appPersistence;
}
