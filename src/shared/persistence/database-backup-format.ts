import type { SQLiteDatabase } from "expo-sqlite";

export const lastroApplicationId = 0x4c535452; // LSTR

export class InvalidDatabaseBackupError extends Error {
  constructor() {
    super("Choose an intact SQLite backup exported from Lastro.");
  }
}

export class NewerDatabaseBackupError extends Error {
  constructor() {
    super("This backup requires a newer version of Lastro.");
  }
}

export async function verifyDatabaseBackup(
  database: SQLiteDatabase,
  latestVersion: number,
) {
  try {
    await database.execAsync("PRAGMA trusted_schema = OFF");
    const app = await database.getFirstAsync<{ application_id: number }>(
      "PRAGMA application_id",
    );
    const version = await database.getFirstAsync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    if (
      app?.application_id !== lastroApplicationId ||
      !version ||
      version.user_version < 1
    ) {
      throw new InvalidDatabaseBackupError();
    }
    if (version.user_version > latestVersion) {
      throw new NewerDatabaseBackupError();
    }
    const integrity = await database.getFirstAsync<{ integrity_check: string }>(
      "PRAGMA integrity_check(1)",
    );
    if (integrity?.integrity_check !== "ok") {
      throw new InvalidDatabaseBackupError();
    }
  } catch (error: unknown) {
    if (
      error instanceof InvalidDatabaseBackupError ||
      error instanceof NewerDatabaseBackupError
    ) {
      throw error;
    }
    throw new InvalidDatabaseBackupError();
  }
}
