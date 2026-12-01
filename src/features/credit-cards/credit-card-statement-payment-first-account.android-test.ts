import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createBankAccountCollection,
  registerBankAccount,
} from "../bank-accounts/bank-account-collection";
import { getBankStatement } from "../bank-accounts/bank-statement";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import { createCreditCardCollection } from "./credit-card-collection";
import {
  createCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  getCreditCardStatementPayments,
  saveCreditCardStatementPayment,
} from "./credit-card-statement-payment";
import { getCreditCardStatement } from "./credit-card-statement";

export function testCreditCardStatementPaymentFirstAccountReopen() {
  const card = {
    id: "credit-card",
    name: "Everyday card",
    limitInCents: 50_000,
    closingDay: 10,
    dueDay: 15,
    registrationOrder: 1,
  };
  const payment = {
    id: "first-account-payment",
    cardId: card.id,
    statementMonth: "2028-02",
    movementDate: "2028-02-10",
    amountInCents: 4_000,
  };

  return testCollectionReopen(
    "lastro-statement-payment-first-account-test",
    (persistence) => {
      const storage = {
        accounts: createBankAccountCollection(persistence),
        cards: createCreditCardCollection(persistence),
        purchases: createCreditCardPurchaseCollection(persistence),
        transactions: createBankTransactionCollection(persistence),
      };
      const collections = Object.values(storage);
      return {
        ...storage,
        preload: async () => {
          await Promise.all(
            collections.map((collection) => collection.preload()),
          );
        },
        cleanup: async () => {
          await Promise.all(
            collections.map((collection) => collection.cleanup()),
          );
        },
      };
    },
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveOneOffCreditCardPurchase(storage.purchases, {
        id: "groceries",
        cardId: card.id,
        description: "Groceries",
        category: "groceries",
        purchaseDate: "2028-02-09",
        amountInCents: 10_000,
      });

      if (getSelectedAccount(storage.accounts.toArray, "")) {
        throw new Error("A fresh database should have no funding account.");
      }
      await registerBankAccount(
        { name: "Everyday account", type: "checking" },
        storage.accounts,
      );
      const account = getSelectedAccount(storage.accounts.toArray, "");
      if (!account) {
        throw new Error("The first bank account should be selected.");
      }
      await saveCreditCardStatementPayment(
        storage,
        { ...payment, accountId: account.id },
        "2028-02-10",
      );
    },
    (storage) => {
      const accounts = storage.accounts.toArray;
      const transactions = storage.transactions.toArray;
      const account = getSelectedAccount(accounts, "");
      const bankStatement = getBankStatement({
        accounts: account ? [account] : [],
        transactions,
        recurrences: [],
        today: new Date(2028, 1, 10, 12),
      });
      const statement = getCreditCardStatement(
        card,
        "2028-02-10",
        storage.purchases.toArray,
        payment.statementMonth,
        [],
        getCreditCardStatementPayments(transactions),
      );
      const movement = bankStatement.summary?.movements[0];

      if (
        account?.name !== "Everyday account" ||
        bankStatement.summary?.movements.length !== 1 ||
        movement?.id !== payment.id ||
        movement.accountId !== account.id ||
        movement.direction !== "debit" ||
        movement.amountInCents !== 4_000 ||
        movement.movementDate !== "2028-02-10" ||
        statement.month !== "2028-02" ||
        statement.remainingBalanceInCents !== 6_000n
      ) {
        throw new Error(
          "The first bank account should recover one payment debit for the original statement after reopening.",
        );
      }
    },
  );
}
