import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankAccountCollection } from "../bank-accounts/bank-account-collection";
import { getBankOverview } from "../bank-accounts/bank-overview";
import { getBankStatement } from "../bank-accounts/bank-statement";
import {
  createBankTransactionCollection,
  insertBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import { createCreditCardCollection } from "./credit-card-collection";
import {
  createCreditCardPurchaseCollection,
  saveCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  getCreditCardStatementPayments,
  saveCreditCardStatementPayment,
  type CreditCardStatementPaymentStorage,
} from "./credit-card-statement-payment";
import { getCreditCardStatement } from "./credit-card-statement";
import { getAvailableCreditByCard } from "./credit-card";

const account = {
  id: "funding-account",
  name: "Everyday",
  type: "checking",
  registrationOrder: 1,
} as const;
const card = {
  id: "credit-card",
  name: "Groceries card",
  limitInCents: 50_000,
  closingDay: 10,
  dueDay: 15,
  registrationOrder: 1,
};
const purchase = {
  id: "groceries",
  cardId: card.id,
  description: "Groceries",
  category: "groceries",
  purchaseDate: "2028-02-09",
  amountInCents: 10_000,
} as const;
const firstPayment = {
  id: "partial-payment",
  cardId: card.id,
  statementMonth: "2028-02",
  accountId: account.id,
  movementDate: "2028-02-10",
  amountInCents: 4_000,
};
const finalPayment = {
  ...firstPayment,
  id: "settling-payment",
  movementDate: "2028-02-16",
  amountInCents: 6_000,
};

function readStatement(
  storage: CreditCardStatementPaymentStorage,
  today: string,
) {
  return getCreditCardStatement(
    card,
    today,
    storage.purchases.toArray,
    "2028-02",
    [],
    getCreditCardStatementPayments(storage.transactions.toArray),
  );
}

export function testCreditCardStatementPaymentSaveReopen() {
  return testCollectionReopen(
    "lastro-credit-card-statement-payment-test",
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
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveCreditCardPurchase(storage.purchases, purchase);
      await insertBankTransaction(storage.transactions, "initial-credit", {
        accountId: account.id,
        movementDate: "2028-02-01",
        description: "Opening deposit",
        direction: "credit",
        category: "transfers",
        amountInCents: 5_000,
      });

      await saveCreditCardStatementPayment(storage, firstPayment, "2028-02-10");
      const open = readStatement(storage, "2028-02-10");
      const due = readStatement(storage, "2028-02-15");
      const overdue = readStatement(storage, "2028-02-16");
      if (
        open.status !== "Open" ||
        open.paymentStatus !== "Partially paid" ||
        open.totalInCents !== 10_000n ||
        open.paidInCents !== 4_000n ||
        open.remainingBalanceInCents !== 6_000n ||
        due.status !== "Closed" ||
        due.paymentStatus !== "Partially paid" ||
        overdue.status !== "Overdue" ||
        overdue.paymentStatus !== "Partially paid"
      ) {
        throw new Error(
          "A partial payment must show the same amounts across open, due, and overdue cycle states.",
        );
      }

      const settlements = await Promise.allSettled([
        saveCreditCardStatementPayment(storage, finalPayment, "2028-02-16"),
        saveCreditCardStatementPayment(
          storage,
          { ...finalPayment, id: "duplicate-submission" },
          "2028-02-16",
        ),
      ]);
      if (
        settlements[0].status !== "fulfilled" ||
        settlements[1].status !== "rejected"
      ) {
        throw new Error(
          "Concurrent new saves must use the latest remaining statement balance.",
        );
      }
    },
    async (storage) => {
      await saveCreditCardStatementPayment(storage, finalPayment, "2028-02-16");
      const payments = getCreditCardStatementPayments(
        storage.transactions.toArray,
      );
      const today = new Date(2028, 1, 16, 12);
      const settled = readStatement(storage, "2028-02-16");
      const available = getAvailableCreditByCard(
        storage.cards.toArray,
        [purchase],
        payments,
        "2028-02-16",
      );
      const bankStatement = getBankStatement({
        accounts: storage.accounts.toArray,
        transactions: storage.transactions.toArray,
        recurrences: [],
        today,
      });
      const overview = getBankOverview(
        storage.accounts.toArray,
        storage.transactions.toArray,
        today,
      );
      const fundingDebit = bankStatement.summary?.movements.find(
        ({ id }) => id === finalPayment.id,
      );
      if (
        settled.status !== "Closed" ||
        settled.paymentStatus !== "Paid" ||
        settled.totalInCents !== 10_000n ||
        settled.paidInCents !== 10_000n ||
        settled.remainingBalanceInCents !== 0n ||
        settled.purchases[0]?.category !== "groceries" ||
        settled.purchases.length !== 1 ||
        available.get(card.id) !== 50_000n ||
        payments.length !== 2 ||
        bankStatement.summary?.movements.length !== 3 ||
        bankStatement.summary.outflowsInCents !== 10_000n ||
        fundingDebit?.direction !== "debit" ||
        fundingDebit.category !== undefined ||
        fundingDebit.description !== "Statement payment" ||
        fundingDebit.accountId !== account.id ||
        fundingDebit.movementDate !== "2028-02-16" ||
        fundingDebit.amountInCents !== 6_000 ||
        overview.accountBalances.get(account.id) !== -5_000n ||
        overview.outflowsInCents !== 10_000n
      ) {
        throw new Error(
          "Reopening and retrying the save must recover the two payments, their bank debits, the settled statement, and the restored card limit.",
        );
      }
    },
  );
}
