import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankTransactionCollection } from "./bank-transaction-collection";

export function testBankTransactionDatabaseReopen() {
  const expected = {
    id: "transaction-1",
    direction: "credit",
    accountId: "account-2",
    amountInCents: 10_045,
    description: "Refund",
    category: "transfers",
    movementDate: "2026-10-23",
    registrationOrder: 3,
  } as const;

  return testCollectionReopen(
    "lastro-bank-transactions-test",
    createBankTransactionCollection,
    async (transactions) => {
      if (transactions.size !== 0) {
        throw new Error("The bank transaction collection must start empty.");
      }
      await transactions.insert(expected).when("settled");
    },
    (transactions) => {
      const recovered = transactions.get(expected.id);
      if (
        recovered?.id !== expected.id ||
        recovered.direction !== expected.direction ||
        recovered.accountId !== expected.accountId ||
        recovered.amountInCents !== expected.amountInCents ||
        recovered.description !== expected.description ||
        recovered.category !== expected.category ||
        recovered.movementDate !== expected.movementDate ||
        recovered.registrationOrder !== expected.registrationOrder
      ) {
        throw new Error(
          "The saved bank transaction was not recovered after reopening.",
        );
      }
    },
  );
}
