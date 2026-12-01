import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import type { openLocalDatabase } from "../../shared/persistence/local-database";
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
  const interruptCardWrite = interruptFirstWrite(writeError);

  return testCollectionReopen(
    "lastro-credit-card-onboarding-test",
    (persistence) =>
      createOnboardingTestStorage(
        createBankAccountCollection(persistence),
        createCreditCardCollection(interruptCardWrite(persistence)),
      ),
    async (storage) => {
      if ((await readOnboardingStep(storage)) !== "bank-account") {
        throw new Error(
          "A fresh installation should open on the first bank account step.",
        );
      }

      await registerBankAccount(
        { name: "Everyday account", type: "checking" },
        storage.accounts,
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

export function testBankAccountOnboardingReopen() {
  const card = {
    name: "Existing card",
    limit: "1000,00",
    closingDay: "25",
    dueDay: "2",
  };
  const account = { name: "Savings", type: "savings" } as const;
  const writeError = new Error("The first bank account write was interrupted.");
  const interruptAccountWrite = interruptFirstWrite(writeError);

  return testCollectionReopen(
    "lastro-bank-account-onboarding-test",
    (persistence) =>
      createOnboardingTestStorage(
        createBankAccountCollection(interruptAccountWrite(persistence)),
        createCreditCardCollection(persistence),
      ),
    async ({ cards }) => {
      await registerCreditCard(card, cards);
    },
    async (storage) => {
      if ((await readOnboardingStep(storage)) !== "bank-account-with-card") {
        throw new Error(
          "An existing card with no account should open the final bank account step.",
        );
      }

      await registerBankAccount(account, storage.accounts).then(
        () => {
          throw new Error("The first bank account registration should fail.");
        },
        (error: unknown) => {
          if (!(error instanceof Error) || error.cause !== writeError)
            throw error;
        },
      );
      if (storage.accounts.size !== 0) {
        throw new Error("A failed registration should leave no saved account.");
      }

      await registerBankAccount(account, storage.accounts);
      if ((await readOnboardingStep(storage)) !== "complete") {
        throw new Error(
          "A successful account retry should complete onboarding when a card already exists.",
        );
      }
    },
    async (storage) => {
      const savedAccount = storage.accounts.toArray[0];
      if (
        (await readOnboardingStep(storage)) !== "complete" ||
        storage.accounts.size !== 1 ||
        savedAccount?.name !== account.name ||
        savedAccount.type !== account.type ||
        storage.cards.size !== 1 ||
        storage.cards.toArray[0]?.name !== card.name
      ) {
        throw new Error(
          "Reopening should recover the single saved account and the existing card.",
        );
      }
    },
  );
}

function createOnboardingTestStorage(
  accounts: ReturnType<typeof createBankAccountCollection>,
  cards: ReturnType<typeof createCreditCardCollection>,
) {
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
}

type Persistence = Awaited<ReturnType<typeof openLocalDatabase>>["persistence"];

function interruptFirstWrite(error: Error) {
  let nextWriteError: Error | undefined = error;

  return (persistence: Persistence): Persistence => ({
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
                if (nextWriteError) {
                  const error = nextWriteError;
                  nextWriteError = undefined;
                  throw error;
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
