import { createExpoSQLitePersistence } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";
import { deleteDatabaseAsync, openDatabaseAsync } from "expo-sqlite";

import { backupFiles } from "../../shared/persistence/backup-files";
import {
  InvalidDatabaseBackupError,
  lastroApplicationId,
  NewerDatabaseBackupError,
} from "../../shared/persistence/database-backup-format";
import {
  localDatabaseVersion,
  openSelectedDatabase,
} from "../../shared/persistence/local-database";
import {
  createBankAccountCollection,
  registerBankAccount,
} from "../bank-accounts/bank-account-collection";
import {
  createCreditCardCollection,
  registerCreditCard,
} from "../credit-cards/credit-card-collection";
import { readOnboardingStep } from "../onboarding/onboarding";
import {
  createDatabaseSnapshot,
  prepareDatabaseRestore,
} from "./database-backup";

type Persistence = ReturnType<typeof createExpoSQLitePersistence>;

async function withRegistrationCollections<Result>(
  persistence: Persistence,
  operation: (collections: {
    accounts: ReturnType<typeof createBankAccountCollection>;
    cards: ReturnType<typeof createCreditCardCollection>;
  }) => Promise<Result>,
) {
  const accounts = createBankAccountCollection(persistence);
  const cards = createCreditCardCollection(persistence);
  try {
    return await operation({ accounts, cards });
  } finally {
    await Promise.all([accounts.cleanup(), cards.cleanup()]);
  }
}

export async function testDatabaseBackupAndRestore() {
  const baseName = `backup-test-${randomUUID()}.db`;
  const sourceName = `${baseName}.source`;
  const snapshotName = `${baseName}.snapshot`;
  const foreignName = `${baseName}.foreign`;
  const futureName = `${baseName}.future`;
  const names = [
    baseName,
    sourceName,
    snapshotName,
    foreignName,
    futureName,
    `${baseName}.restored`,
  ];

  try {
    const current = (await openSelectedDatabase(baseName)).storage;
    try {
      await withRegistrationCollections(current.persistence, ({ accounts }) =>
        registerBankAccount(
          { name: "Current account", type: "checking" },
          accounts,
        ),
      );
    } finally {
      await current.close();
    }

    const source = await openDatabaseAsync(sourceName, {
      useNewConnection: true,
    });
    try {
      await source.execAsync(
        "PRAGMA journal_mode = WAL; PRAGMA user_version = 3; CREATE TABLE backup_probe (value TEXT); INSERT INTO backup_probe VALUES ('Full database');",
      );
      await withRegistrationCollections(
        createExpoSQLitePersistence({ database: source }),
        async ({ accounts, cards }) => {
          await registerBankAccount(
            { name: "Saved account", type: "savings" },
            accounts,
          );
          await registerCreditCard(
            {
              name: "Saved card",
              limit: "1000,00",
              closingDay: "25",
              dueDay: "2",
            },
            cards,
          );
          await createDatabaseSnapshot(sourceName, snapshotName);
        },
      );
    } finally {
      await source.closeAsync();
    }

    const foreign = await openDatabaseAsync(foreignName, {
      useNewConnection: true,
    });
    try {
      await foreign.execAsync("CREATE TABLE unrelated (value TEXT)");
    } finally {
      await foreign.closeAsync();
    }
    await prepareDatabaseRestore(foreignName).then(
      () => {
        throw new Error("A foreign SQLite database should be rejected.");
      },
      (error: unknown) => {
        if (!(error instanceof InvalidDatabaseBackupError)) throw error;
      },
    );

    const future = await openDatabaseAsync(futureName, {
      useNewConnection: true,
    });
    try {
      await future.execAsync(
        `PRAGMA application_id = ${lastroApplicationId}; PRAGMA user_version = ${localDatabaseVersion + 1};`,
      );
    } finally {
      await future.closeAsync();
    }
    await prepareDatabaseRestore(futureName).then(
      () => {
        throw new Error("A newer SQLite schema should be rejected.");
      },
      (error: unknown) => {
        if (!(error instanceof NewerDatabaseBackupError)) throw error;
      },
    );

    // Simulate a pending file that no longer passes validation at startup.
    await backupFiles.scheduleRestore(baseName, foreignName);
    const failed = await openSelectedDatabase(baseName);
    try {
      await withRegistrationCollections(
        failed.storage.persistence,
        async ({ accounts }) => {
          await accounts.preload();
          if (
            failed.outcome !== "failed" ||
            accounts.toArray[0]?.name !== "Current account"
          ) {
            throw new Error(
              "A failed restore should reopen the original database.",
            );
          }
        },
      );
    } finally {
      await failed.storage.close();
    }

    await prepareDatabaseRestore(snapshotName);
    await backupFiles.scheduleRestore(baseName, snapshotName);
    const restored = await openSelectedDatabase(baseName);
    try {
      if (restored.outcome !== "restored") {
        throw new Error(
          "A verified older backup should activate successfully.",
        );
      }
    } finally {
      await restored.storage.close();
    }

    const reopened = await openSelectedDatabase(baseName);
    try {
      await withRegistrationCollections(
        reopened.storage.persistence,
        async (collections) => {
          if (
            (await readOnboardingStep(collections)) !== "complete" ||
            collections.accounts.size !== 1 ||
            collections.accounts.toArray[0]?.name !== "Saved account" ||
            collections.cards.toArray[0]?.name !== "Saved card"
          ) {
            throw new Error(
              "Reopening should recover the backup's TanStack records.",
            );
          }
        },
      );
      const database = await openDatabaseAsync(reopened.storage.databaseName, {
        useNewConnection: true,
      });
      try {
        const probe = await database.getFirstAsync<{ value: string }>(
          "SELECT value FROM backup_probe",
        );
        const version = await database.getFirstAsync<{ user_version: number }>(
          "PRAGMA user_version",
        );
        if (
          probe?.value !== "Full database" ||
          version?.user_version !== localDatabaseVersion
        ) {
          throw new Error(
            "The restore should preserve the entire SQLite snapshot and run migrations.",
          );
        }
      } finally {
        await database.closeAsync();
      }
    } finally {
      await reopened.storage.close();
    }
  } finally {
    await Promise.allSettled(names.map((name) => deleteDatabaseAsync(name)));
  }
}
