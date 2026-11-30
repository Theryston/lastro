import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankAccountCollection } from "./bank-account-collection";

export function testBankAccountDatabaseReopen() {
  const expected = {
    id: "account-1",
    name: "Everyday account",
    type: "payment",
    registrationOrder: 1,
  } as const;

  return testCollectionReopen(
    "lastro-bank-accounts-test",
    createBankAccountCollection,
    async (accounts) => {
      if (accounts.size !== 0) {
        throw new Error("The bank account collection must start empty.");
      }
      await accounts.insert(expected).when("settled");
    },
    (accounts) => {
      const recovered = accounts.get(expected.id);
      if (
        recovered?.id !== expected.id ||
        recovered.name !== expected.name ||
        recovered.type !== expected.type ||
        recovered.registrationOrder !== expected.registrationOrder
      ) {
        throw new Error(
          "The saved bank account was not recovered after reopening.",
        );
      }
    },
  );
}
