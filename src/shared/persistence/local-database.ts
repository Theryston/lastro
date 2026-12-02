import { createExpoSQLitePersistence } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";

import { initializeCategoryCatalog } from "../../features/categories/initialize-category-catalog";
import { backupFiles } from "./backup-files";
import { verifyDatabaseBackup } from "./database-backup-format";

const migrations: readonly {
  version: number;
  run?: (transaction: SQLiteDatabase, previousVersion: number) => Promise<void>;
}[] = [
  { version: 1 },
  // Statement payment debits extend bank transaction JSON without changing existing rows.
  { version: 2 },
  // Pending statement payment attempts use a separate persisted collection.
  { version: 3 },
  { version: 4, run: initializeCategoryCatalog },
];
export const localDatabaseVersion = Math.max(
  ...migrations.map(({ version }) => version),
);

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

export async function openLocalDatabase(
  databaseName: string,
  { fromBackup = false }: { fromBackup?: boolean } = {},
) {
  ensureSecureUuidAvailable();
  const database = await openDatabaseAsync(databaseName, {
    useNewConnection: true,
  });

  try {
    if (fromBackup) {
      await verifyDatabaseBackup(database, localDatabaseVersion);
      // A staged backup must be installable as a single file.
      await database.execAsync("PRAGMA journal_mode = DELETE");
    }
    await database.withExclusiveTransactionAsync(async (transaction) => {
      const version = await transaction.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version",
      );
      const currentVersion = version?.user_version ?? 0;

      for (const migration of migrations) {
        if (migration.version <= currentVersion) {
          continue;
        }
        await migration.run?.(transaction, currentVersion);
        await transaction.execAsync(
          `PRAGMA user_version = ${migration.version}`,
        );
      }
    });

    return {
      databaseName,
      persistence: createExpoSQLitePersistence({ database }),
      close: () => database.closeAsync(),
    };
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}

const appDatabaseName = __DEV__ ? "lastro.db" : "lastro-production.db";

type RestoreOutcome = "restored" | "failed";
let restoreOutcome: RestoreOutcome | undefined;
let appDatabase: ReturnType<typeof openLocalDatabase> | undefined;

export async function openSelectedDatabase(baseName: string) {
  const { active, pending } = await backupFiles.getDatabaseSelection(baseName);
  if (!pending) return { storage: await openLocalDatabase(active) };

  let storage: Awaited<ReturnType<typeof openLocalDatabase>> | undefined;
  try {
    storage = await openLocalDatabase(pending, { fromBackup: true });
    await backupFiles.finishRestore(baseName, true);
    return { storage, outcome: "restored" as const };
  } catch {
    try {
      await storage?.close();
    } finally {
      await backupFiles.finishRestore(baseName, false);
    }
    return {
      storage: await openLocalDatabase(active),
      outcome: "failed" as const,
    };
  }
}

export function getAppDatabase() {
  appDatabase ??= openSelectedDatabase(appDatabaseName)
    .then(({ storage, outcome }) => {
      restoreOutcome = outcome;
      return storage;
    })
    .catch((error: unknown) => {
      appDatabase = undefined;
      throw error;
    });

  return appDatabase;
}

export async function getAppPersistence() {
  return (await getAppDatabase()).persistence;
}

export async function scheduleAppDatabaseRestore(stagedName: string) {
  await backupFiles.scheduleRestore(appDatabaseName, stagedName);
}

export async function cancelAppDatabaseRestore() {
  await backupFiles.finishRestore(appDatabaseName, false);
}

export function consumeDatabaseRestoreOutcome() {
  const outcome = restoreOutcome;
  restoreOutcome = undefined;
  return outcome;
}
