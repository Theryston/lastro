import { reloadAppAsync } from "expo";
import { randomUUID } from "expo-crypto";
import {
  defaultDatabaseDirectory,
  deleteDatabaseAsync,
  openDatabaseAsync,
} from "expo-sqlite";

import { backupFiles } from "../../shared/persistence/backup-files";
import {
  InvalidDatabaseBackupError,
  lastroApplicationId,
  verifyDatabaseBackup,
} from "../../shared/persistence/database-backup-format";
import {
  cancelAppDatabaseRestore,
  getAppDatabase,
  localDatabaseVersion,
  openLocalDatabase,
  scheduleAppDatabaseRestore,
} from "../../shared/persistence/local-database";
import { createBankAccountCollection } from "../bank-accounts/bank-account-collection";
import { createCreditCardCollection } from "../credit-cards/credit-card-collection";
import { readOnboardingStep } from "../onboarding/onboarding";

export async function createDatabaseSnapshot(
  databaseName: string,
  snapshotName: string,
) {
  const source = await openDatabaseAsync(databaseName, {
    useNewConnection: true,
  });
  try {
    await source.execAsync("PRAGMA busy_timeout = 5000");
    await source.runAsync(
      "VACUUM INTO ?",
      `${defaultDatabaseDirectory}/${snapshotName}`,
    );
  } finally {
    await source.closeAsync();
  }

  const snapshot = await openDatabaseAsync(snapshotName, {
    useNewConnection: true,
  });
  try {
    await snapshot.execAsync(`PRAGMA application_id = ${lastroApplicationId}`);
    await verifyDatabaseBackup(snapshot, localDatabaseVersion);
  } finally {
    await snapshot.closeAsync();
  }
}

export async function prepareDatabaseRestore(stagedName: string) {
  const storage = await openLocalDatabase(stagedName, { fromBackup: true });
  const accounts = createBankAccountCollection(storage.persistence);
  const cards = createCreditCardCollection(storage.persistence);
  try {
    if ((await readOnboardingStep({ accounts, cards })) !== "complete") {
      throw new InvalidDatabaseBackupError();
    }
  } finally {
    try {
      await Promise.allSettled([accounts.cleanup(), cards.cleanup()]);
    } finally {
      await storage.close();
    }
  }
}

async function withTemporaryDatabase<Result>(
  operation: (name: string) => Promise<Result>,
) {
  const name = `lastro-backup-${randomUUID()}.sqlite`;
  try {
    return await operation(name);
  } finally {
    // A cancelled picker or a scheduled restore can leave no file here.
    await deleteDatabaseAsync(name).catch(() => undefined);
  }
}

export function exportBackup() {
  const timestamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  return withTemporaryDatabase(async (name) => {
    const { databaseName } = await getAppDatabase();
    await createDatabaseSnapshot(databaseName, name);
    return backupFiles.saveBackup(name, `lastro-${timestamp}Z.sqlite`);
  });
}

export function restoreBackup(confirm: (fileName: string) => Promise<boolean>) {
  return withTemporaryDatabase(async (name) => {
    const fileName = await backupFiles.pickBackup(name);
    if (!fileName) return;

    await prepareDatabaseRestore(name);
    if (!(await confirm(fileName))) return;

    await scheduleAppDatabaseRestore(name);
    try {
      await reloadAppAsync("Restore Lastro database");
    } catch (error) {
      await cancelAppDatabaseRestore();
      throw error;
    }
  });
}
