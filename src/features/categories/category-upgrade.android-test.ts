import { createExpoSQLitePersistence } from "@tanstack/expo-db-sqlite-persistence";
import { randomUUID } from "expo-crypto";
import { deleteDatabaseAsync, openDatabaseAsync } from "expo-sqlite";

import { openLocalDatabase } from "../../shared/persistence/local-database";
import { createBankRecurrenceCollection } from "../bank-recurrences/bank-recurrence-collection";
import { createBankRecurrenceSkipCollection } from "../bank-recurrences/bank-recurrence-skip-collection";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { createCreditCardRecurrenceCollection } from "../credit-card-recurrences/credit-card-recurrence-collection";
import { createCreditCardPurchaseCollection } from "../credit-cards/credit-card-purchase-collection";
import { getActiveCategories, resolveCategory } from "./category";
import { getCategoryCollectionForPersistence } from "./category-collection";
import { deleteCategory } from "./category-deletion";

type Persistence = Awaited<ReturnType<typeof openLocalDatabase>>["persistence"];

function legacyRecords(persistence: Persistence) {
  return {
    transactions: createBankTransactionCollection(persistence),
    bankRecurrences: createBankRecurrenceCollection(persistence),
    skips: createBankRecurrenceSkipCollection(persistence),
    purchases: createCreditCardPurchaseCollection(persistence),
    cardRecurrences: createCreditCardRecurrenceCollection(persistence),
  };
}

async function writeLegacyRecords(
  databaseName: string,
  otherInHistoryOnly: boolean,
) {
  const database = await openDatabaseAsync(databaseName, {
    useNewConnection: true,
  });
  const records = legacyRecords(createExpoSQLitePersistence({ database }));
  try {
    await database.execAsync("PRAGMA user_version = 3");
    await records.transactions
      .insert([
        {
          id: "legacy-credit",
          registrationOrder: 1,
          direction: "credit",
          accountId: "bank-account",
          amountInCents: 100_00,
          description: "Old transfer",
          movementDate: "2026-08-15",
          category: "transfers",
        },
        {
          id: "legacy-debit",
          registrationOrder: 2,
          direction: "debit",
          accountId: "bank-account",
          amountInCents: 3_00,
          description: "Old expense",
          movementDate: "2026-08-16",
          category: otherInHistoryOnly ? "groceries" : "other",
        },
      ])
      .when("settled");
    await records.bankRecurrences
      .insert({
        id: "legacy-bank-recurrence",
        accountId: "bank-account",
        amountInCents: 20_00,
        description: "Legacy rent",
        frequency: "monthly",
        firstScheduledDate: "2026-08-01",
        category: "housing",
      })
      .when("settled");
    await records.skips
      .insert({
        id: "legacy-bank-recurrence:2026-08-01",
        recurrenceId: "legacy-bank-recurrence",
        scheduledDate: "2026-08-01",
        category: "transport",
      })
      .when("settled");
    await records.purchases
      .insert({
        id: "legacy-purchase",
        cardId: "credit-card",
        amountInCents: 4_00,
        description: "Old medicine",
        purchaseDate: "2026-08-01",
        category: "health",
      })
      .when("settled");
    await records.cardRecurrences
      .insert({
        id: "legacy-card-recurrence",
        cardId: "credit-card",
        amountInCents: 5_00,
        description: "Legacy subscription",
        frequency: "monthly",
        firstScheduledDate: "2026-08-01",
        category: "subscriptions",
        categoryHistory: [
          {
            through: "2026-08-01",
            category: otherInHistoryOnly ? "other" : "insurance",
          },
        ],
      })
      .when("settled");
  } finally {
    await Promise.all(
      Object.values(records).map((collection) => collection.cleanup()),
    );
    await database.closeAsync();
  }
}

async function checkUpgradedRecords(
  databaseName: string,
  otherInHistoryOnly: boolean,
  stage: "delete-starter" | "verify-deleted-starter",
) {
  const database = await openLocalDatabase(databaseName);
  const { transactions, bankRecurrences, skips, purchases, cardRecurrences } =
    legacyRecords(database.persistence);
  const catalog = getCategoryCollectionForPersistence(database.persistence);
  const collections = [
    catalog,
    transactions,
    bankRecurrences,
    skips,
    purchases,
    cardRecurrences,
  ];
  try {
    await Promise.all(collections.map((collection) => collection.preload()));
    const active = getActiveCategories(catalog.toArray);
    if (!active.some(({ name }) => name === "Other")) {
      throw new Error("The upgraded catalog did not keep Other active.");
    }
    const hasHealth = active.some(({ id }) => id === "health");
    const beforeDeletion = stage === "delete-starter";
    if (
      active.length !== (beforeDeletion ? 11 : 10) ||
      hasHealth !== beforeDeletion
    ) {
      throw new Error(
        "The upgraded catalog did not retain the expected active starters.",
      );
    }
    const cardRecurrence = cardRecurrences.get("legacy-card-recurrence");
    const actual = [
      transactions.get("legacy-credit")?.category,
      transactions.get("legacy-debit")?.category,
      bankRecurrences.get("legacy-bank-recurrence")?.category,
      skips.get("legacy-bank-recurrence:2026-08-01")?.category,
      purchases.get("legacy-purchase")?.category,
      cardRecurrence?.category,
      cardRecurrence?.categoryHistory?.[0]?.category,
    ].map((id) => resolveCategory(catalog.toArray, id)?.name);
    const expected = [
      "Transfers",
      otherInHistoryOnly ? "Groceries" : "Other",
      "Housing",
      "Transport",
      "Health",
      "Subscriptions",
      otherInHistoryOnly ? "Other" : "Insurance",
    ];
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(
        `Legacy assignments did not resolve: ${actual.join(", ")}.`,
      );
    }
    if (beforeDeletion) {
      const result = await deleteCategory(
        { categories: catalog, bankRecurrences, cardRecurrences, purchases },
        "health",
      );
      if (result.status !== "deleted") {
        throw new Error(
          "Could not delete the starter referenced by a legacy purchase.",
        );
      }
    }
  } finally {
    await Promise.all(collections.map((collection) => collection.cleanup()));
    await database.close();
  }
}

export async function testCategoryCatalogUpgradeReopen() {
  for (const otherInHistoryOnly of [false, true]) {
    const databaseName = `lastro-category-upgrade-${randomUUID()}.db`;
    try {
      await writeLegacyRecords(databaseName, otherInHistoryOnly);
      await checkUpgradedRecords(
        databaseName,
        otherInHistoryOnly,
        "delete-starter",
      );
      await checkUpgradedRecords(
        databaseName,
        otherInHistoryOnly,
        "verify-deleted-starter",
      );
    } finally {
      await deleteDatabaseAsync(databaseName);
    }
  }
}
