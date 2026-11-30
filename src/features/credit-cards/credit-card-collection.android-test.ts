import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createCreditCardCollection } from "./credit-card-collection";

export function testCreditCardDatabaseReopen() {
  const expected = {
    id: "card-1",
    name: "Everyday card",
    limitInCents: 123456,
    closingDay: 31,
    dueDay: 5,
    registrationOrder: 1,
  };

  return testCollectionReopen(
    "lastro-credit-cards-test",
    createCreditCardCollection,
    async (cards) => {
      if (cards.size !== 0) {
        throw new Error("The credit card collection must start empty.");
      }
      await cards.insert(expected).when("settled");
    },
    (cards) => {
      const recovered = cards.get(expected.id);
      if (
        recovered?.id !== expected.id ||
        recovered.name !== expected.name ||
        recovered.limitInCents !== expected.limitInCents ||
        recovered.closingDay !== expected.closingDay ||
        recovered.dueDay !== expected.dueDay ||
        recovered.registrationOrder !== expected.registrationOrder
      ) {
        throw new Error(
          "The saved credit card was not recovered after reopening.",
        );
      }
    },
  );
}
