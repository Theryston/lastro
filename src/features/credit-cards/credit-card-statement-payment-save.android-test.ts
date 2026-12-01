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
  StatementPaymentInputError,
  type CreditCardStatementPaymentStorage,
} from "./credit-card-statement-payment";
import { getCreditCardStatement } from "./credit-card-statement";
import {
  getAvailableCreditByCard,
  getUnusedCreditInCents,
} from "./credit-card";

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
  purchaseDate: "2028-01-11",
  amountInCents: 10_000,
} as const;
const firstPayment = {
  id: "partial-payment",
  cardId: card.id,
  statementMonth: "2028-02",
  accountId: account.id,
  movementDate: "2028-01-11",
  amountInCents: 3_000,
};
const sameDayPayment = {
  ...firstPayment,
  id: "second-partial-payment",
  amountInCents: 1_000,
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
  month = "2028-02",
) {
  return getCreditCardStatement(
    card,
    today,
    storage.purchases.toArray,
    month,
    [],
    getCreditCardStatementPayments(storage.transactions.toArray),
  );
}

function createPaymentTestStorage(
  persistence: Parameters<typeof createBankAccountCollection>[0],
) {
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
      await Promise.all(collections.map((collection) => collection.preload()));
    },
    cleanup: async () => {
      await Promise.all(collections.map((collection) => collection.cleanup()));
    },
  };
}

export function testCreditCardStatementPaymentSaveReopen() {
  return testCollectionReopen(
    "lastro-credit-card-statement-payment-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveCreditCardPurchase(storage.purchases, purchase);
      await insertBankTransaction(storage.transactions, "initial-credit", {
        accountId: account.id,
        movementDate: "2028-01-01",
        description: "Opening deposit",
        direction: "credit",
        category: "transfers",
        amountInCents: 5_000,
      });

      for (const movementDate of ["2028-01-10", "2028-02-11", "2028-02-30"]) {
        try {
          await saveCreditCardStatementPayment(
            storage,
            { ...firstPayment, movementDate },
            "2028-02-10",
          );
        } catch (error: unknown) {
          if (error instanceof StatementPaymentInputError) continue;
          throw error;
        }
        throw new Error(
          `An invalid payment date was accepted: ${movementDate}`,
        );
      }
      await saveCreditCardStatementPayment(storage, firstPayment, "2028-02-10");
      await saveCreditCardStatementPayment(
        storage,
        sameDayPayment,
        "2028-02-10",
      );
      const open = readStatement(storage, "2028-02-10");
      const due = readStatement(storage, "2028-02-15");
      const overdue = readStatement(storage, "2028-02-16");
      if (
        open.status !== "Open" ||
        open.firstDate !== "2028-01-11" ||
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

      await Promise.all([
        saveCreditCardStatementPayment(storage, finalPayment, "2028-02-17"),
        saveCreditCardStatementPayment(storage, finalPayment, "2028-02-16"),
      ]);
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
      const availableBeforeLatePayment = getAvailableCreditByCard(
        storage.cards.toArray,
        [purchase],
        payments,
        "2028-02-15",
      );
      const january = getBankStatement({
        accounts: storage.accounts.toArray,
        transactions: storage.transactions.toArray,
        recurrences: [],
        today,
        requestedMonth: "2028-01",
      });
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
      const openingPaymentDebit = january.summary?.movements.find(
        ({ id }) => id === firstPayment.id,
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
        availableBeforeLatePayment.get(card.id) !== 44_000n ||
        payments.length !== 3 ||
        january.summary?.outflowsInCents !== 4_000n ||
        january.summary.movements[0]?.id !== sameDayPayment.id ||
        january.summary.movements[1]?.id !== firstPayment.id ||
        openingPaymentDebit?.movementDate !== "2028-01-11" ||
        bankStatement.summary?.movements.length !== 1 ||
        bankStatement.summary.outflowsInCents !== 6_000n ||
        fundingDebit?.direction !== "debit" ||
        fundingDebit.category !== undefined ||
        fundingDebit.description !== "Statement payment" ||
        fundingDebit.accountId !== account.id ||
        fundingDebit.movementDate !== "2028-02-16" ||
        fundingDebit.amountInCents !== 6_000 ||
        overview.accountBalances.get(account.id) !== -5_000n ||
        overview.outflowsInCents !== 6_000n
      ) {
        throw new Error(
          "Reopening and retrying the save must recover the three payments in their effective periods, preserve same-day registration order, and restore the card limit.",
        );
      }
    },
  );
}

export function testCreditCardStatementExcessReopen() {
  const today = "2028-02-09";
  const targetPurchase = { ...purchase, amountInCents: 30_000 };
  const olderPurchase = {
    ...purchase,
    id: "january-groceries",
    purchaseDate: "2028-01-10",
    amountInCents: 4_000,
  };
  const excessPayment = { ...firstPayment, amountInCents: 35_000 };
  return testCollectionReopen(
    "lastro-credit-card-statement-excess-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveCreditCardPurchase(storage.purchases, targetPurchase);
      await saveCreditCardPurchase(storage.purchases, olderPurchase);
      await insertBankTransaction(storage.transactions, "opening-deposit", {
        accountId: account.id,
        movementDate: "2028-01-01",
        description: "Opening deposit",
        direction: "credit",
        category: "transfers",
        amountInCents: 10_000,
      });
      await saveCreditCardStatementPayment(storage, excessPayment, today);
    },
    async (storage) => {
      const selected = readStatement(storage, today);
      const older = readStatement(storage, today, "2028-01");
      const allocation = selected.paymentAllocations.get(excessPayment.id);
      const bankDate = new Date(2028, 1, 9, 12);
      const bankStatement = getBankStatement({
        accounts: storage.accounts.toArray,
        transactions: storage.transactions.toArray,
        recurrences: [],
        today: bankDate,
        requestedMonth: "2028-01",
      });
      const selectedPayment = selected.paymentHistory[0];
      const olderPayment = older.paymentHistory[0];
      const bankDebit = bankStatement.summary?.movements.find(
        ({ direction }) => direction === "debit",
      );
      if (
        selectedPayment?.id !== excessPayment.id ||
        olderPayment?.id !== selectedPayment.id ||
        bankDebit?.id !== selectedPayment.id ||
        bankDebit.description !== "Statement payment" ||
        selectedPayment.accountId !== account.id ||
        selectedPayment.accountId !== bankDebit.accountId ||
        selectedPayment.movementDate !== "2028-01-11" ||
        selectedPayment.movementDate !== bankDebit.movementDate ||
        selectedPayment.amountInCents !== 35_000 ||
        selectedPayment.amountInCents !== bankDebit.amountInCents
      ) {
        throw new Error(
          "After reopening, both covered cycles and the funding account must identify the same recorded payment.",
        );
      }
      const balance = getBankOverview(
        storage.accounts.toArray,
        storage.transactions.toArray,
        bankDate,
      ).accountBalances.get(account.id);
      const payments = getCreditCardStatementPayments(
        storage.transactions.toArray,
      );
      const availableCredit = getAvailableCreditByCard(
        storage.cards.toArray,
        [targetPurchase, olderPurchase],
        payments,
        today,
      );

      if (
        selected.paidInCents !== 30_000n ||
        selected.remainingBalanceInCents !== 0n ||
        older.paidInCents !== 4_000n ||
        older.remainingBalanceInCents !== 0n ||
        selected.unusedCreditInCents !== 1_000n ||
        allocation?.appliedByMonth.get("2028-02") !== 30_000n ||
        allocation.appliedByMonth.get("2028-01") !== 4_000n ||
        allocation.unusedCreditInCents !== 1_000n ||
        payments.length !== 1 ||
        availableCredit.get(card.id) !== 51_000n ||
        bankStatement.summary?.outflowsInCents !== 35_000n ||
        bankStatement.summary.movements.filter(
          ({ direction }) => direction === "debit",
        ).length !== 1 ||
        balance !== -25_000n
      ) {
        throw new Error(
          "An excess payment must restore both allocations and the remaining credit after reopening, with one debit for the full payment.",
        );
      }

      await saveCreditCardPurchase(storage.purchases, {
        ...olderPurchase,
        id: "forgotten-january-groceries",
        amountInCents: 1_000,
      });
      const updated = readStatement(storage, today).paymentAllocations.get(
        bankDebit.id,
      );
      if (
        updated?.appliedByMonth.get("2028-02") !== 30_000n ||
        updated.appliedByMonth.get("2028-01") !== 5_000n ||
        updated.unusedCreditInCents !== 0n
      ) {
        throw new Error(
          "The same payment must show current allocations after a backdated purchase.",
        );
      }
    },
  );
}

export function testCreditCardStatementAdvanceReopen() {
  const today = "2028-02-08";
  const fundedCard = { ...card, limitInCents: 100_000 };
  const advance = {
    ...firstPayment,
    movementDate: today,
    amountInCents: 5_000,
  };
  return testCollectionReopen(
    "lastro-credit-card-statement-advance-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await storage.cards
        .insert(fundedCard, { optimistic: false })
        .when("settled");
      await saveCreditCardStatementPayment(storage, advance, today);
    },
    (storage) => {
      const statement = readStatement(storage, today);
      const payments = getCreditCardStatementPayments(
        storage.transactions.toArray,
      );
      const available = getAvailableCreditByCard(
        [fundedCard],
        [],
        payments,
        today,
      ).get(card.id);
      if (
        statement.status !== "Open" ||
        statement.paymentStatus !== undefined ||
        statement.totalInCents !== 0n ||
        statement.paidInCents !== 0n ||
        statement.remainingBalanceInCents !== 0n ||
        available !== 105_000n ||
        getUnusedCreditInCents(fundedCard, available) !== 5_000n
      ) {
        throw new Error(
          "A R$50 advance on an empty statement must show R$1,050 available on a R$1,000 card, including R$50 of unused credit.",
        );
      }

      const closed = readStatement(storage, "2028-02-11");
      const next = readStatement(storage, "2028-02-11", "2028-03");
      if (
        closed.status !== "Closed" ||
        closed.month !== "2028-02" ||
        closed.purchases.length !== 0 ||
        closed.paymentHistory[0]?.id !== advance.id ||
        closed.paymentAllocations.get(advance.id)?.unusedCreditInCents !==
          5_000n ||
        next.previousMonth !== closed.month ||
        next.paymentHistory.length !== 0
      ) {
        throw new Error(
          "The advance must remain in the closed target's history even though the target has no purchases.",
        );
      }
    },
  );
}
