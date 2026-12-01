import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createBankRecurrenceCollection,
  endBankRecurrence,
  registerBankRecurrence,
} from "../bank-recurrences/bank-recurrence-collection";
import {
  createBankTransactionCollection,
  insertBankTransaction,
  updateBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import {
  createCreditCardRecurrenceCollection,
  registerCreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { endCreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence-management";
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
import { deleteCategory } from "./category-deletion";

function createTestCatalog(
  persistence: Parameters<typeof getCategoryCollectionForPersistence>[0],
) {
  const categories = getCategoryCollectionForPersistence(persistence);
  const bankRecurrences = createBankRecurrenceCollection(persistence);
  const transactions = createBankTransactionCollection(persistence);
  const cardRecurrences = createCreditCardRecurrenceCollection(persistence);
  const cards = createCreditCardCollection(persistence);
  const purchases = createCreditCardPurchaseCollection(persistence);
  return {
    categories,
    bankRecurrences,
    transactions,
    cardRecurrences,
    cards,
    purchases,
    preload: async () => {
      await categories.preload();
      await bankRecurrences.preload();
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
      await bankRecurrences.cleanup();
      await categories.cleanup();
    },
  };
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
