import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import type { openLocalDatabase } from "./local-database";
import { testCollectionReopen } from "./test-collection-reopen.android-test";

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

export function testLocalDatabaseReopen() {
  const expected = { id: "record-1", value: "Saved on Android" };

  return testCollectionReopen(
    "lastro-persistence-test",
    createTestCollection,
    async (collection) => {
      if (collection.size !== 0) {
        throw new Error("The test collection must start empty.");
      }
      await collection.insert(expected).when("settled");
    },
    (collection) => {
      const recovered = collection.get(expected.id);
      if (recovered?.id !== expected.id || recovered.value !== expected.value) {
        throw new Error("The saved record was not recovered after reopening.");
      }
    },
  );
}
