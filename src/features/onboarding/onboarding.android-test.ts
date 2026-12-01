import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createBankAccountCollection,
  registerBankAccount,
} from "../bank-accounts/bank-account-collection";
import {
  createCreditCardCollection,
  registerCreditCard,
} from "../credit-cards/credit-card-collection";
import { readOnboardingStep } from "./onboarding";

export function testCreditCardOnboardingReopen() {
  const card = {
    name: "Everyday card",
    limit: "1234,56",
    closingDay: "25",
    dueDay: "2",
  };
  const writeError = new Error("The first credit card write was interrupted.");
  let interruptNextCardWrite = true;

  return testCollectionReopen(
    "lastro-credit-card-onboarding-test",
    (persistence) => {
      const accounts = createBankAccountCollection(persistence);
      const cards = createCreditCardCollection({
        ...persistence,
        resolvePersistenceForCollection(options) {
          const resolved =
            persistence.resolvePersistenceForCollection?.(options) ??
            persistence;

          return {
            ...resolved,
            adapter: new Proxy(resolved.adapter, {
              get(adapter, property, receiver) {
                if (property === "applyCommittedTx") {
                  return async (
                    ...args: Parameters<typeof adapter.applyCommittedTx>
                  ) => {
                    if (interruptNextCardWrite) {
                      interruptNextCardWrite = false;
                      throw writeError;
                    }
                    return adapter.applyCommittedTx(...args);
                  };
                }

                const value: unknown = Reflect.get(adapter, property, receiver);
                return typeof value === "function"
                  ? value.bind(adapter)
                  : value;
              },
            }),
          };
        },
      });
      return {
        accounts,
        cards,
        preload: async () => {
          await Promise.all([accounts.preload(), cards.preload()]);
        },
        cleanup: async () => {
          await Promise.all([accounts.cleanup(), cards.cleanup()]);
        },
      };
    },
    async ({ accounts }) => {
      await registerBankAccount(
        { name: "Everyday account", type: "checking" },
        accounts,
      );
    },
    async (storage) => {
      if ((await readOnboardingStep(storage)) !== "credit-card") {
        throw new Error(
          "An existing account with no card should reopen on credit card registration.",
        );
      }

      await registerCreditCard(card, storage.cards).then(
        () => {
          throw new Error("The first credit card registration should fail.");
        },
        (error: unknown) => {
          if (!(error instanceof Error) || error.cause !== writeError)
            throw error;
        },
      );
      if ((await readOnboardingStep(storage)) !== "credit-card") {
        throw new Error(
          "A failed card registration should leave the step pending.",
        );
      }

      await registerCreditCard(card, storage.cards);
      if ((await readOnboardingStep(storage)) !== "complete") {
        throw new Error("A successful retry should complete onboarding.");
      }
    },
    async (storage) => {
      if (
        (await readOnboardingStep(storage)) !== "complete" ||
        storage.accounts.toArray[0]?.name !== "Everyday account" ||
        storage.cards.size !== 1 ||
        storage.cards.toArray[0]?.name !== card.name
      ) {
        throw new Error(
          "Reopening should recover the account and the single saved card.",
        );
      }
    },
  );
}
