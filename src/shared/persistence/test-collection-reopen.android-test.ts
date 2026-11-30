import { randomUUID } from "expo-crypto";
import { deleteDatabaseAsync } from "expo-sqlite";

import { openLocalDatabase } from "./local-database";

type Persistence = Awaited<ReturnType<typeof openLocalDatabase>>["persistence"];
type TestCollection = {
  preload: () => Promise<void>;
  cleanup: () => Promise<void>;
};

export async function testCollectionReopen<Collection extends TestCollection>(
  databasePrefix: string,
  createCollection: (persistence: Persistence) => Collection,
  write: (collection: Collection) => Promise<void>,
  verify: (collection: Collection) => void | Promise<void>,
  ...additionalChecks: ((collection: Collection) => void | Promise<void>)[]
) {
  const databaseName = `${databasePrefix}-${randomUUID()}.db`;

  async function withCollection(
    check: (collection: Collection) => void | Promise<void>,
  ) {
    const database = await openLocalDatabase(databaseName);
    try {
      const collection = createCollection(database.persistence);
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
    await withCollection(write);
    await withCollection(verify);
    for (const check of additionalChecks) {
      await withCollection(check);
    }
  } finally {
    await deleteDatabaseAsync(databaseName);
  }
}
