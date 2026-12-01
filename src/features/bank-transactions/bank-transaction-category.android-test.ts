import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getActiveCategories, resolveCategory } from "../categories/category";
import {
  createCategory,
  getCategoryCollectionForPersistence,
  updateCategory,
} from "../categories/category-collection";
import { summarizeBankMovements } from "./bank-movement-summary";
import {
  createBankTransactionCollection,
  insertBankTransaction,
  updateBankTransaction,
} from "./bank-transaction-collection";

function categoryTransactionCollections(
  persistence: Parameters<typeof getCategoryCollectionForPersistence>[0],
) {
  const categories = getCategoryCollectionForPersistence(persistence);
  const transactions = createBankTransactionCollection(persistence);
  return {
    categories,
    transactions,
    async preload() {
      await categories.preload();
      await transactions.preload();
    },
    async cleanup() {
      await transactions.cleanup();
      await categories.cleanup();
    },
  };
}

export function testBankTransactionCategoriesReopen() {
  return testCollectionReopen(
    "lastro-bank-transaction-categories-test",
    categoryTransactionCollections,
    async ({ categories, transactions }) => {
      const created = await createCategory(categories, {
        name: "Refunds",
        icon: "wallet",
      });
      if (!("category" in created)) throw new Error(created.error);

      await insertBankTransaction(transactions, "refund", {
        direction: "credit",
        accountId: "account-1",
        amountInCents: 10_000,
        description: "Shop refund",
        movementDate: "2026-11-10",
        category: created.category.id,
      });
      await insertBankTransaction(transactions, "purchase", {
        direction: "debit",
        accountId: "account-1",
        amountInCents: 2_000,
        description: "Restaurant",
        movementDate: "2026-11-11",
      });
    },
    async ({ categories, transactions }) => {
      const refund = transactions.get("refund");
      const purchase = transactions.get("purchase");
      const category = resolveCategory(categories.toArray, refund?.category);
      if (
        !refund ||
        !purchase ||
        purchase.category !== undefined ||
        category?.name !== "Refunds" ||
        category.icon !== "wallet"
      ) {
        throw new Error(
          "The categorized credit or uncategorized debit was not recovered.",
        );
      }
      await updateBankTransaction(transactions, refund.id, {
        ...refund,
        category: undefined,
      });
      await updateBankTransaction(transactions, purchase.id, {
        ...purchase,
        category: "income",
      });
    },
    ({ categories, transactions }) => {
      const refund = transactions.get("refund");
      const purchase = transactions.get("purchase");
      if (
        !refund ||
        refund.category !== undefined ||
        resolveCategory(categories.toArray, purchase?.category)?.name !==
          "Income"
      ) {
        throw new Error(
          "The cleared credit or recategorized debit was not recovered.",
        );
      }

      const summary = summarizeBankMovements(
        transactions.toArray,
        "2026-11-01",
        "2026-11-30",
      );
      if (summary.balanceInCents !== 8_000n) {
        throw new Error("Editing only categories changed the bank balance.");
      }
    },
  );
}

export function testCategoryEditsOnSavedBankTransactionsReopen() {
  let customId: string;
  return testCollectionReopen(
    "lastro-edited-category-test",
    categoryTransactionCollections,
    async ({ categories, transactions }) => {
      const created = await createCategory(categories, { name: "Refunds" });
      if (!("category" in created)) throw new Error(created.error);
      customId = created.category.id;

      await insertBankTransaction(transactions, "refund", {
        direction: "credit",
        accountId: "account-1",
        amountInCents: 10_000,
        description: "Shop refund",
        movementDate: "2026-11-10",
        category: customId,
      });
      await insertBankTransaction(transactions, "purchase", {
        direction: "debit",
        accountId: "account-1",
        amountInCents: 2_000,
        description: "Weekly shopping",
        movementDate: "2026-11-11",
        category: "groceries",
      });

      const [blank, duplicate] = await Promise.all([
        updateCategory(categories, customId, { name: "  ", icon: "bag" }),
        updateCategory(categories, customId, {
          name: "  gROCERIES ",
          icon: "bag",
        }),
      ]);
      if (!("error" in blank) || !("error" in duplicate)) {
        throw new Error(
          "The category edit accepted a blank or duplicate name.",
        );
      }

      const starterEdit = await updateCategory(categories, "groceries", {
        name: "  groceries  ",
        icon: "food",
      });
      const customEdit = await updateCategory(categories, customId, {
        name: "  Adjustments  ",
        icon: "wallet",
      });
      if (!("category" in starterEdit) || !("category" in customEdit)) {
        throw new Error("A valid starter or custom category edit failed.");
      }
      const unchanged = await updateCategory(categories, customId, {
        name: customEdit.category.name,
        icon: customEdit.category.icon,
      });
      if (!("category" in unchanged)) {
        throw new Error("Saving a category without changes failed.");
      }
    },
    ({ categories, transactions }) => {
      const refund = transactions.get("refund");
      const purchase = transactions.get("purchase");
      const refundCategory = resolveCategory(
        categories.toArray,
        refund?.category,
      );
      const purchaseCategory = resolveCategory(
        categories.toArray,
        purchase?.category,
      );
      if (
        refund?.category !== customId ||
        purchase?.category !== "groceries" ||
        refundCategory?.name !== "Adjustments" ||
        refundCategory.icon !== "wallet" ||
        purchaseCategory?.name !== "groceries" ||
        purchaseCategory.icon !== "food"
      ) {
        throw new Error(
          "Saved transactions did not resolve their edited categories.",
        );
      }
      if (getActiveCategories(categories.toArray)[0]?.id !== customId) {
        throw new Error("The active catalog did not sort by the edited name.");
      }
    },
  );
}
