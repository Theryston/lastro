import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getBankRecurrenceCharge } from "../bank-recurrences/bank-recurrence";
import {
  createBankRecurrenceCollection,
  endBankRecurrence,
  registerBankRecurrence,
} from "../bank-recurrences/bank-recurrence-collection";
import { confirmBankRecurrenceCharge } from "../bank-recurrences/bank-recurrence-confirmation";
import {
  createBankRecurrenceSkipCollection,
  reopenBankRecurrenceCharge,
  skipBankRecurrenceCharge,
} from "../bank-recurrences/bank-recurrence-skip-collection";
import {
  createBankTransactionCollection,
  insertBankTransaction,
  updateBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import { getCreditCardRecurrenceCharge } from "../credit-card-recurrences/credit-card-recurrence";
import {
  createCreditCardRecurrenceCollection,
  registerCreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { correctCreditCardRecurrenceCharge } from "../credit-card-recurrences/credit-card-recurrence-correction";
import { endCreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence-management";
import { processDueCreditCardRecurrences } from "../credit-card-recurrences/credit-card-recurrence-posting";
import { createCreditCardCollection } from "../credit-cards/credit-card-collection";
import {
  createCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
  updateOneOffCreditCardPurchaseCategory,
} from "../credit-cards/credit-card-purchase-collection";
import { getActiveCategories, resolveCategory } from "./category";
import {
  createCategory,
  getCategoryCollectionForPersistence,
  updateCategory,
} from "./category-collection";
import {
  deleteCategory,
  getCategoryDeletionPreview,
  resumeCategoryDeletion,
} from "./category-deletion";

function createTestCatalog(
  persistence: Parameters<typeof getCategoryCollectionForPersistence>[0],
) {
  const categories = getCategoryCollectionForPersistence(persistence);
  const bankRecurrences = createBankRecurrenceCollection(persistence);
  const skips = createBankRecurrenceSkipCollection(persistence);
  const transactions = createBankTransactionCollection(persistence);
  const cardRecurrences = createCreditCardRecurrenceCollection(persistence);
  const cards = createCreditCardCollection(persistence);
  const purchases = createCreditCardPurchaseCollection(persistence);
  return {
    categories,
    bankRecurrences,
    skips,
    transactions,
    cardRecurrences,
    cards,
    purchases,
    preload: async () => {
      await categories.preload();
      await bankRecurrences.preload();
      await skips.preload();
      await transactions.preload();
      await cardRecurrences.preload();
      await cards.preload();
      await purchases.preload();
    },
    cleanup: async () => {
      await purchases.cleanup();
      await cards.cleanup();
      await cardRecurrences.cleanup();
      await transactions.cleanup();
      await skips.cleanup();
      await bankRecurrences.cleanup();
      await categories.cleanup();
    },
  };
}

export function testInterruptedCategoryReplacementReopen() {
  const categoryId = "subscriptions";
  const replacementId = "housing";
  const registeredOn = "2028-03-06";
  const cutoff = "2028-03-13";
  const reopenedOn = "2028-03-20";
  const terms = {
    description: "Weekly subscription",
    category: categoryId,
    amountInCents: 1_099,
    frequency: "weekly",
    firstScheduledDate: registeredOn,
  } as const;
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 100_000,
    closingDay: 25,
    dueDay: 5,
    registrationOrder: 1,
  };
  let interruptCollection: string | undefined;

  function createStorage(persistence: Parameters<typeof createTestCatalog>[0]) {
    return createTestCatalog({
      ...persistence,
      resolvePersistenceForCollection(options) {
        const resolved =
          persistence.resolvePersistenceForCollection?.(options) ?? persistence;
        return {
          ...resolved,
          adapter: new Proxy(resolved.adapter, {
            get(adapter, property, receiver) {
              if (property === "applyCommittedTx") {
                return async (
                  ...args: Parameters<typeof adapter.applyCommittedTx>
                ) => {
                  if (interruptCollection === options.collectionId) {
                    throw new Error("The SQLite write was interrupted.");
                  }
                  return adapter.applyCommittedTx(...args);
                };
              }
              const value: unknown = Reflect.get(adapter, property, receiver);
              return typeof value === "function" ? value.bind(adapter) : value;
            },
          }),
        };
      },
    });
  }

  return testCollectionReopen(
    "lastro-interrupted-category-replacement-test",
    createStorage,
    async (storage) => {
      const { bankRecurrences, cardRecurrences, cards, purchases, categories } =
        storage;
      const cardStorage = { recurrences: cardRecurrences, cards, purchases };
      await cards.insert(card, { optimistic: false }).when("settled");
      await registerBankRecurrence(
        bankRecurrences,
        "bank",
        { ...terms, accountId: "checking" },
        registeredOn,
      );
      await registerCreditCardRecurrence(
        cardStorage,
        "card",
        { ...terms, cardId: card.id },
        registeredOn,
      );
      const preview = await getCategoryDeletionPreview(storage, categoryId);
      if (!preview) throw new Error("The deletion preview is missing.");
      interruptCollection = "credit-card-purchases";
      const confirmation = { impact: preview.impact, replacementId };
      const result = await deleteCategory(
        storage,
        categoryId,
        confirmation,
        () => new Date(2028, 2, 13, 23, 45),
      );
      const retry = await deleteCategory(
        storage,
        categoryId,
        confirmation,
        () => new Date(2028, 2, 20),
      );
      if (
        result.status !== "retry-required" ||
        retry.status !== "retry-required"
      ) {
        throw new Error("An interrupted replacement must be retryable.");
      }
      if (
        !resolveCategory(getActiveCategories(categories.toArray), categoryId) ||
        bankRecurrences.get("bank")?.category !== replacementId
      ) {
        throw new Error(
          "This scenario must interrupt the deletion after the first series write.",
        );
      }

      const concurrentCommands = await Promise.allSettled([
        processDueCreditCardRecurrences(cardStorage, reopenedOn),
        endBankRecurrence(bankRecurrences, "bank", reopenedOn),
        createCategory(categories, { name: "Another category" }),
      ]);
      if (concurrentCommands.some(({ status }) => status !== "rejected")) {
        throw new Error(
          "Other commands ran before the pending replacement finished.",
        );
      }
    },
    async (storage) => {
      interruptCollection = "categories";
      const [recovery] = await Promise.allSettled([
        resumeCategoryDeletion(storage),
      ]);
      if (recovery.status !== "rejected") {
        throw new Error(
          "Startup must wait when finishing the pending deletion fails.",
        );
      }
      const [catchUp] = await Promise.allSettled([
        processDueCreditCardRecurrences(
          {
            recurrences: storage.cardRecurrences,
            purchases: storage.purchases,
          },
          reopenedOn,
        ),
      ]);
      if (catchUp.status !== "rejected") {
        throw new Error(
          "Catch-up started while the catalog removal was incomplete.",
        );
      }
    },
    async (storage) => {
      interruptCollection = undefined;
      await resumeCategoryDeletion(storage);
      await resumeCategoryDeletion(storage);
      const { categories, bankRecurrences, cardRecurrences, purchases } =
        storage;
      const cardStorage = { recurrences: cardRecurrences, purchases };
      await processDueCreditCardRecurrences(cardStorage, reopenedOn);
      await processDueCreditCardRecurrences(cardStorage, reopenedOn);
      const assignments = purchases.toArray
        .map(({ purchaseDate, category }) => [purchaseDate, category])
        .sort();
      if (
        resolveCategory(getActiveCategories(categories.toArray), categoryId) ||
        resolveCategory(categories.toArray, categoryId)?.icon !== "music" ||
        bankRecurrences.get("bank")?.category !== replacementId ||
        bankRecurrences.get("bank")?.endedOn ||
        cardRecurrences.get("card")?.category !== replacementId ||
        JSON.stringify(assignments) !==
          JSON.stringify([
            [registeredOn, categoryId],
            [cutoff, categoryId],
            [reopenedOn, replacementId],
          ])
      ) {
        throw new Error(
          "Recovery lost category history, moved the cutoff, or duplicated a purchase.",
        );
      }
    },
  );
}

export function testCategoryReplacementConfirmationReopen() {
  const categoryId = "subscriptions";
  const today = "2028-03-06";
  const terms = {
    accountId: "checking",
    description: "Subscription",
    category: categoryId,
    amountInCents: 1_099,
    frequency: "monthly",
    firstScheduledDate: today,
  } as const;
  let replacementId: string;

  return testCollectionReopen(
    "lastro-category-replacement-confirmation-test",
    createTestCatalog,
    async (storage) => {
      const { categories, bankRecurrences } = storage;
      await registerBankRecurrence(bankRecurrences, "first", terms, today);

      for (const { id } of getActiveCategories(categories.toArray)) {
        if (id !== categoryId) await deleteCategory(storage, id);
      }

      const preview = await getCategoryDeletionPreview(storage, categoryId);
      if (!preview || preview.affectedCount !== 1) {
        throw new Error("The preview did not count the active series.");
      }
      const missing = await deleteCategory(storage, categoryId, {
        impact: preview.impact,
      });
      const same = await deleteCategory(storage, categoryId, {
        impact: preview.impact,
        replacementId: categoryId,
      });
      const deleted = await deleteCategory(storage, categoryId, {
        impact: preview.impact,
        replacementId: "housing",
      });
      if (
        missing.status !== "replacement-required" ||
        same.status !== "invalid-replacement" ||
        deleted.status !== "invalid-replacement" ||
        getActiveCategories(categories.toArray).length !== 1
      ) {
        throw new Error("Deletion proceeded without another active category.");
      }

      const created = await createCategory(categories, { name: "Replacement" });
      if (!("category" in created)) throw new Error(created.error);
      replacementId = created.category.id;

      await endBankRecurrence(bankRecurrences, "first", today);
      await registerBankRecurrence(bankRecurrences, "second", terms, today);
      const stale = await deleteCategory(storage, categoryId, {
        impact: preview.impact,
        replacementId,
      });
      if (
        stale.status !== "confirmation-changed" ||
        stale.affectedCount !== 1
      ) {
        throw new Error("A different series accepted the old confirmation.");
      }
      const result = await deleteCategory(storage, categoryId, {
        impact: stale.impact,
        replacementId,
      });
      if (result.status !== "deleted")
        throw new Error("The updated confirmation failed.");
    },
    ({ categories, bankRecurrences }) => {
      if (
        getActiveCategories(categories.toArray)[0]?.id !== replacementId ||
        bankRecurrences.get("first")?.category !== categoryId ||
        bankRecurrences.get("second")?.category !== replacementId
      ) {
        throw new Error(
          "Deletion did not apply the confirmed replacement scope.",
        );
      }
    },
  );
}

export function testCategoryReplacementReopen() {
  const categoryId = "subscriptions";
  const replacementId = "housing";
  const registeredOn = "2028-03-06";
  const confirmedOn = "2028-03-20";
  const afterCutoff = "2028-03-27";
  const terms = {
    description: "Weekly subscription",
    category: categoryId,
    amountInCents: 1_099,
    frequency: "weekly",
    firstScheduledDate: registeredOn,
  } as const;
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 100_000,
    closingDay: 25,
    dueDay: 5,
    registrationOrder: 1,
  };

  return testCollectionReopen(
    "lastro-category-replacement-test",
    createTestCatalog,
    async (storage) => {
      const {
        bankRecurrences,
        transactions,
        skips,
        cardRecurrences,
        cards,
        purchases,
      } = storage;
      const cardStorage = { recurrences: cardRecurrences, cards, purchases };
      await cards.insert(card, { optimistic: false }).when("settled");
      await registerBankRecurrence(
        bankRecurrences,
        "bank",
        { ...terms, accountId: "checking" },
        registeredOn,
      );
      await registerCreditCardRecurrence(
        cardStorage,
        "card",
        { ...terms, cardId: card.id },
        registeredOn,
      );
      await confirmBankRecurrenceCharge(
        bankRecurrences,
        transactions,
        skips,
        {
          recurrenceId: "bank",
          scheduledDate: registeredOn,
          movementDate: registeredOn,
        },
        registeredOn,
      );
      await skipBankRecurrenceCharge(
        bankRecurrences,
        transactions,
        skips,
        { recurrenceId: "bank", scheduledDate: "2028-03-13" },
        confirmedOn,
      );
      await correctCreditCardRecurrenceCharge(
        cardStorage,
        { recurrenceId: "card", scheduledDate: "2028-03-13" },
        "skip",
        registeredOn,
      );
      const preview = await getCategoryDeletionPreview(storage, categoryId);
      if (!preview || preview.affectedCount !== 2) {
        throw new Error("Deletion must count both active series.");
      }
      const result = await deleteCategory(
        storage,
        categoryId,
        { impact: preview.impact, replacementId },
        () => new Date(2028, 2, 20, 23, 45),
      );
      if (result.status !== "deleted")
        throw new Error("Deletion with a valid replacement failed.");
    },
    async ({
      categories,
      bankRecurrences,
      transactions,
      skips,
      cardRecurrences,
      cards,
      purchases,
    }) => {
      const bankRecurrence = bankRecurrences.get("bank");
      const cardRecurrence = cardRecurrences.get("card");
      if (!bankRecurrence || !cardRecurrence)
        throw new Error("Both series must survive replacement.");
      const bankCharge = (date: string) =>
        getBankRecurrenceCharge(
          bankRecurrence,
          date,
          afterCutoff,
          transactions.toArray,
          skips.toArray,
        );
      const cardCharge = (date: string) =>
        getCreditCardRecurrenceCharge(cardRecurrence, date, purchases.toArray);
      if (
        resolveCategory(getActiveCategories(categories.toArray), categoryId) ||
        resolveCategory(categories.toArray, categoryId)?.name !==
          "Subscriptions" ||
        bankCharge(registeredOn)?.category !== categoryId ||
        bankCharge("2028-03-13")?.category !== categoryId ||
        bankCharge(confirmedOn)?.category !== replacementId ||
        bankCharge(afterCutoff)?.category !== replacementId ||
        cardCharge(confirmedOn)?.status !== "posted" ||
        cardCharge(confirmedOn)?.category !== categoryId ||
        cardCharge(afterCutoff)?.category !== replacementId
      ) {
        throw new Error(
          "Replacement changed recorded history or applied the wrong charge cutoff.",
        );
      }

      const cardStorage = { recurrences: cardRecurrences, cards, purchases };
      await correctCreditCardRecurrenceCharge(
        cardStorage,
        { recurrenceId: "card", scheduledDate: "2028-03-13" },
        "restore",
        afterCutoff,
      );
      await reopenBankRecurrenceCharge(
        bankRecurrences,
        transactions,
        skips,
        { recurrenceId: "bank", scheduledDate: "2028-03-13" },
        afterCutoff,
      );
      await processDueCreditCardRecurrences(cardStorage, afterCutoff);
      if (
        cardCharge("2028-03-13")?.status !== "posted" ||
        cardCharge("2028-03-13")?.category !== categoryId ||
        cardCharge(afterCutoff)?.status !== "posted" ||
        cardCharge(afterCutoff)?.category !== replacementId ||
        bankCharge("2028-03-13")?.status !== "pending" ||
        bankCharge("2028-03-13")?.category !== replacementId
      ) {
        throw new Error(
          "Reopened or restored charges used the wrong category.",
        );
      }
    },
  );
}

export function testActiveRecurrencesBlockCategoryDeletionReopen() {
  const today = "2028-03-06";
  const categoryId = "subscriptions";
  const terms = {
    description: "Music subscription",
    category: categoryId,
    amountInCents: 1_099,
    frequency: "monthly",
    firstScheduledDate: today,
  } as const;
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 100_000,
    closingDay: 25,
    dueDay: 5,
    registrationOrder: 1,
  };

  return testCollectionReopen(
    "lastro-active-recurrence-category-deletion-test",
    createTestCatalog,
    async (storage) => {
      const { bankRecurrences, cardRecurrences, cards, purchases, categories } =
        storage;
      const cardStorage = { recurrences: cardRecurrences, cards, purchases };
      await cards.insert(card, { optimistic: false }).when("settled");
      await registerBankRecurrence(
        bankRecurrences,
        "bank-music",
        { ...terms, accountId: "checking" },
        today,
      );
      const bankImpact = await deleteCategory(storage, categoryId);
      if (
        bankImpact.status !== "replacement-required" ||
        bankImpact.affectedCount !== 1
      ) {
        throw new Error("An active bank recurrence did not block deletion.");
      }

      await registerCreditCardRecurrence(
        cardStorage,
        "card-music",
        { ...terms, cardId: card.id },
        today,
      );
      await endBankRecurrence(bankRecurrences, "bank-music", today);
      const cardImpact = await deleteCategory(storage, categoryId);
      if (
        cardImpact.status !== "replacement-required" ||
        cardImpact.affectedCount !== 1 ||
        !resolveCategory(getActiveCategories(categories.toArray), categoryId)
      ) {
        throw new Error("An active card recurrence did not block deletion.");
      }

      await endCreditCardRecurrence(cardStorage, "card-music", today);
      if ((await deleteCategory(storage, categoryId)).status !== "deleted") {
        throw new Error("Ended recurrences prevented category deletion.");
      }
    },
    ({ categories, bankRecurrences, cardRecurrences, purchases }) => {
      const cardPurchase = purchases.toArray.find(({ recurrenceCharge }) =>
        Boolean(recurrenceCharge),
      );
      const historicalReferences = [
        bankRecurrences.get("bank-music")?.category,
        cardRecurrences.get("card-music")?.category,
        cardPurchase?.category,
      ];
      if (
        historicalReferences.some(
          (id) =>
            resolveCategory(categories.toArray, id)?.name !== "Subscriptions",
        )
      ) {
        throw new Error("Deletion changed the category in recurrence history.");
      }
    },
  );
}

export function testUnusedCategoryDeletionReopen() {
  let recreatedId: string;
  return testCollectionReopen(
    "lastro-unused-category-deletion-test",
    createTestCatalog,
    async (storage) => {
      const result = await deleteCategory(storage, "groceries");
      if (result.status !== "deleted") {
        throw new Error("An unused starter category could not be deleted.");
      }
    },
    async ({ categories }) => {
      if (
        getActiveCategories(categories.toArray).some(
          ({ id }) => id === "groceries",
        )
      ) {
        throw new Error("Reopening recreated the deleted starter category.");
      }

      const recreated = await createCategory(categories, { name: "Groceries" });
      if (!("category" in recreated) || recreated.category.id === "groceries") {
        throw new Error("The deleted name could not be reused independently.");
      }
      recreatedId = recreated.category.id;
      await updateCategory(categories, recreatedId, {
        name: "Market",
        icon: "food",
      });
    },
    ({ categories }) => {
      const original = resolveCategory(categories.toArray, "groceries");
      const active = getActiveCategories(categories.toArray);
      const recreated = resolveCategory(active, recreatedId);
      if (
        original?.name !== "Groceries" ||
        original.icon !== "bag" ||
        resolveCategory(active, "groceries") ||
        recreated?.name !== "Market" ||
        recreated.icon !== "food"
      ) {
        throw new Error(
          "The new category's edits changed the deleted category.",
        );
      }
    },
  );
}

export function testHistoricalCategoryDeletionReopen() {
  const bankDebit = {
    direction: "debit",
    accountId: "checking",
    amountInCents: 2_500,
    description: "Monthly medicine",
    movementDate: "2028-03-05",
    category: "health",
  } as const;
  const cardPurchase = {
    id: "vitamins",
    cardId: "everyday-card",
    amountInCents: 1_250,
    description: "Vitamins",
    purchaseDate: "2028-03-05",
    category: "health",
  };

  return testCollectionReopen(
    "lastro-historical-category-deletion-test",
    createTestCatalog,
    async (storage) => {
      await insertBankTransaction(storage.transactions, "medicine", bankDebit);
      await saveOneOffCreditCardPurchase(storage.purchases, cardPurchase);
      if ((await deleteCategory(storage, "health")).status !== "deleted") {
        throw new Error("A historical category could not be deleted.");
      }
    },
    async ({ transactions, purchases }) => {
      await updateBankTransaction(transactions, "medicine", {
        ...bankDebit,
        description: "Pharmacy purchase",
      });
      await updateOneOffCreditCardPurchaseCategory(
        purchases,
        cardPurchase.id,
        cardPurchase.category,
      );

      const newAssignments = await Promise.allSettled([
        insertBankTransaction(transactions, "new-debit", bankDebit),
        saveOneOffCreditCardPurchase(purchases, {
          ...cardPurchase,
          id: "new-purchase",
        }),
      ]);
      if (newAssignments.some(({ status }) => status !== "rejected")) {
        throw new Error("A new record accepted the deleted category.");
      }
    },
    ({ categories, transactions, purchases }) => {
      const debit = transactions.get("medicine");
      const purchase = purchases.get(cardPurchase.id);
      const historicalCategory = resolveCategory(
        categories.toArray,
        debit?.category,
      );
      if (
        historicalCategory?.name !== "Health" ||
        historicalCategory.icon !== "heart" ||
        purchase?.category !== debit?.category ||
        debit?.description !== "Pharmacy purchase" ||
        resolveCategory(getActiveCategories(categories.toArray), "health")
      ) {
        throw new Error(
          "The edited debit or card purchase lost its historical category.",
        );
      }
    },
  );
}
