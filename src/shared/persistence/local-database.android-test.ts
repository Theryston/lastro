import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";
import { deleteDatabaseAsync } from "expo-sqlite";

import { openLocalDatabase } from "./local-database";

type TestRecord = { id: string; value: string };

function createTestCollection(
  persistence: Awaited<ReturnType<typeof openLocalDatabase>>["persistence"],
) {
  return createCollection(
    persistedCollectionOptions<TestRecord, string>({
      id: "persistence-test-records",
      getKey: (record) => record.id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

export async function testLocalDatabaseReopen() {
  const databaseName = `lastro-persistence-test-${randomUUID()}.db`;
  const expected = { id: "record-1", value: "Saved on Android" };

  async function withTestCollection(
    check: (
      collection: ReturnType<typeof createTestCollection>,
    ) => Promise<void>,
  ) {
    const database = await openLocalDatabase(databaseName);
    try {
      const collection = createTestCollection(database.persistence);
      try {
        await collection.preload();
        await check(collection);
      } finally {
        await collection.cleanup();
      }
    } finally {
      await database.close();
    }
  }

  try {
    await withTestCollection(async (collection) => {
      if (collection.size !== 0) {
        throw new Error("The test collection must start empty.");
      }
      await collection.insert(expected).when("settled");
    });

    await withTestCollection(async (collection) => {
      const recovered = collection.get(expected.id);
      if (recovered?.id !== expected.id || recovered.value !== expected.value) {
        throw new Error("The saved record was not recovered after reopening.");
      }
    });
  } finally {
    await deleteDatabaseAsync(databaseName);
  }
}
