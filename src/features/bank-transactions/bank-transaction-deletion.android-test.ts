import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankTransactionCollection } from "./bank-transaction-collection";
import { deleteBankTransaction } from "./delete-bank-transaction";

export function testBankTransactionDeletionReopen() {
  const remaining = {
    id: "remaining-transfer",
    direction: "credit",
    accountId: "account-1",
    amountInCents: 20_000,
    description: "Remaining transfer",
    category: "transfers",
    movementDate: "2026-10-24",
    registrationOrder: 2,
  } as const;
  const removed = {
    ...remaining,
    id: "removed-transfer",
    description: "Removed transfer",
    movementDate: "2026-10-23",
    registrationOrder: 1,
  };

  return testCollectionReopen(
    "lastro-bank-transaction-deletion-test",
    createBankTransactionCollection,
    async (transactions) => {
      await transactions.insert([removed, remaining]).when("settled");
      await deleteBankTransaction(transactions, removed.id);
    },
    (transactions) => {
      if (transactions.has(removed.id)) {
        throw new Error(
          "The deleted transaction was recovered after reopening.",
        );
      }
      if (!transactions.has(remaining.id)) {
        throw new Error("The remaining transaction was lost after reopening.");
      }
    },
  );
}
