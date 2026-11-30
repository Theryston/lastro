import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createBankTransactionCollection,
  updateBankTransaction,
} from "./bank-transaction-collection";

export function testBankTransactionUpdateReopen() {
  return testCollectionReopen(
    "lastro-bank-transaction-update-test",
    createBankTransactionCollection,
    async (transactions) => {
      await transactions
        .insert({
          id: "expense-1",
          direction: "debit",
          accountId: "account-1",
          amountInCents: 2_000,
          description: "Weekly shop",
          category: "groceries",
          movementDate: "2026-11-01",
          registrationOrder: 7,
        })
        .when("settled");
      const correctedExpense = {
        direction: "debit",
        accountId: "account-2",
        amountInCents: 2_550,
        description: "Train ticket",
        category: "transport",
        movementDate: "2026-10-31",
      } as const;
      await updateBankTransaction(transactions, "expense-1", correctedExpense);

      let rejected = false;
      const transfer = {
        ...correctedExpense,
        direction: "credit",
        category: "transfers",
      } as const;
      try {
        await updateBankTransaction(transactions, "expense-1", transfer);
      } catch {
        rejected = true;
      }
      if (!rejected) {
        throw new Error("An edit changed the type of a saved transaction.");
      }
    },
    (transactions) => {
      const saved = transactions.get("expense-1");
      if (
        transactions.size !== 1 ||
        saved?.id !== "expense-1" ||
        saved.direction !== "debit" ||
        saved.accountId !== "account-2" ||
        saved.amountInCents !== 2_550 ||
        saved.description !== "Train ticket" ||
        saved.category !== "transport" ||
        saved.movementDate !== "2026-10-31" ||
        saved.registrationOrder !== 7
      ) {
        throw new Error(
          "The corrected bank transaction was not recovered with its original identity and registration order.",
        );
      }
    },
  );
}
