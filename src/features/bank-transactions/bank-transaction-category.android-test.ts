import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { resolveCategory } from "../categories/category";
import {
  createCategory,
  getCategoryCollectionForPersistence,
} from "../categories/category-collection";
import { summarizeBankMovements } from "./bank-movement-summary";
import {
  createBankTransactionCollection,
  insertBankTransaction,
  updateBankTransaction,
} from "./bank-transaction-collection";

export function testBankTransactionCategoriesReopen() {
  return testCollectionReopen(
    "lastro-bank-transaction-categories-test",
    (persistence) => {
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
    },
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
