import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankAccountCollection } from "../bank-accounts/bank-account-collection";
import { getBankOverview } from "../bank-accounts/bank-overview";
import { getBankStatement } from "../bank-accounts/bank-statement";
import {
  createBankTransactionCollection,
  insertBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import { createCreditCardCollection } from "./credit-card-collection";
import { getPostedCreditCardPurchases } from "./credit-card-purchase";
import {
  createCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  acknowledgeCreditCardStatementPayment,
  deleteCreditCardStatementPayment,
  getBankBalanceAfterStatementPayment,
  getCreditCardStatementPayments,
  reopenUnrecordedStatementPayment,
  saveCreditCardStatementPayment,
  stageCreditCardStatementPayment,
  submitPendingCreditCardStatementPayment,
  StatementPaymentInputError,
  type CreditCardStatementPaymentStorage,
  updateCreditCardStatementPayment,
} from "./credit-card-statement-payment";
import {
  createPendingStatementPaymentCollection,
  getPendingStatementPayment,
} from "./pending-statement-payment-collection";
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
    pending: createPendingStatementPaymentCollection(persistence),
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
      await saveOneOffCreditCardPurchase(storage.purchases, purchase);
      await insertBankTransaction(storage.transactions, "initial-credit", {
        accountId: account.id,
        movementDate: "2028-01-01",
        description: "Opening deposit",
        direction: "credit",
        category: "transfers",
        amountInCents: 5_000,
      });

      for (const movementDate of ["2028-01-09", "2028-02-11", "2028-02-30"]) {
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
      const open = readStatement(storage, "2028-02-09");
      const due = readStatement(storage, "2028-02-15");
      const overdue = readStatement(storage, "2028-02-16");
      if (
        open.status !== "Open" ||
        open.firstDate !== "2028-01-10" ||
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
    purchaseDate: "2028-01-09",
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
      await saveOneOffCreditCardPurchase(storage.purchases, targetPurchase);
      await saveOneOffCreditCardPurchase(storage.purchases, olderPurchase);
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

      await saveOneOffCreditCardPurchase(storage.purchases, {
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

export function testCreditCardStatementPaymentCorrectionsReopen() {
  const today = "2028-02-09";
  const bankDate = new Date(2028, 1, 9, 12);
  const payment = {
    ...firstPayment,
    movementDate: today,
    amountInCents: 35_000,
  };
  const revisedPayment = {
    amountInCents: 30_000,
    accountId: payment.accountId,
    movementDate: payment.movementDate,
  };

  function readResults(storage: CreditCardStatementPaymentStorage) {
    const accounts = storage.accounts.toArray;
    const transactions = storage.transactions.toArray;
    const bank = getBankStatement({
      accounts,
      transactions,
      recurrences: [],
      today: bankDate,
    });
    const selected = readStatement(storage, today);
    const older = readStatement(storage, today, "2028-01");
    return {
      debits: bank.summary?.movements.filter(
        ({ direction }) => direction === "debit",
      ),
      bankBalance: getBankOverview(
        accounts,
        transactions,
        bankDate,
      ).accountBalances.get(account.id),
      selected,
      older,
      available: getAvailableCreditByCard(
        storage.cards.toArray,
        getPostedCreditCardPurchases(storage.purchases.toArray),
        getCreditCardStatementPayments(transactions),
        today,
      ).get(card.id),
    };
  }

  return testCollectionReopen(
    "lastro-credit-card-statement-payment-corrections-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveOneOffCreditCardPurchase(storage.purchases, {
        ...purchase,
        amountInCents: 30_000,
      });
      await saveOneOffCreditCardPurchase(storage.purchases, {
        ...purchase,
        id: "older-groceries",
        purchaseDate: "2028-01-09",
        amountInCents: 4_000,
      });
      await insertBankTransaction(storage.transactions, "opening-deposit", {
        accountId: account.id,
        movementDate: "2028-01-01",
        description: "Opening deposit",
        direction: "credit",
        category: "transfers",
        amountInCents: 10_000,
      });
      await saveCreditCardStatementPayment(storage, payment, today);
    },
    async (storage) => {
      const { debits, bankBalance, selected, older, available } =
        readResults(storage);
      const debit = debits?.[0];
      const allocation = debit && selected.paymentAllocations.get(debit.id);
      const groceriesTotal = [...selected.purchases, ...older.purchases]
        .filter(({ category }) => category === "groceries")
        .reduce(
          (total, { amountInCents }) => total + BigInt(amountInCents),
          0n,
        );
      if (
        debits?.length !== 1 ||
        debit?.id !== payment.id ||
        debit.amountInCents !== 35_000 ||
        debit.category !== undefined ||
        bankBalance !== -25_000n ||
        selected.paymentStatus !== "Paid" ||
        older.paymentStatus !== "Paid" ||
        selected.purchases.length !== 1 ||
        selected.purchases[0]?.purchaseDate !== "2028-01-11" ||
        selected.totalInCents !== 30_000n ||
        older.purchases.length !== 1 ||
        older.purchases[0]?.purchaseDate !== "2028-01-09" ||
        older.totalInCents !== 4_000n ||
        groceriesTotal !== 34_000n ||
        allocation?.appliedByMonth.get("2028-02") !== 30_000n ||
        allocation.appliedByMonth.get("2028-01") !== 4_000n ||
        allocation.unusedCreditInCents !== 1_000n ||
        available !== 51_000n
      ) {
        throw new Error(
          "Reopening must recover one uncategorized R$350 debit, R$340 of groceries on the original dates, and R$10 of unused credit.",
        );
      }
      await updateCreditCardStatementPayment(
        storage,
        debit.id,
        revisedPayment,
        today,
      );
    },
    async (storage) => {
      const { debits, bankBalance, selected, older, available } =
        readResults(storage);
      const debit = debits?.[0];
      if (
        debits?.length !== 1 ||
        debit?.id !== payment.id ||
        debit.amountInCents !== 30_000 ||
        bankBalance !== -20_000n ||
        selected.paymentStatus !== "Paid" ||
        selected.remainingBalanceInCents !== 0n ||
        older.remainingBalanceInCents !== 4_000n ||
        selected.paymentAllocations.get(debit.id)?.unusedCreditInCents !== 0n ||
        available !== 46_000n
      ) {
        throw new Error(
          "The edited debit must survive reopening and leave R$40 due on the older statement.",
        );
      }
      await updateCreditCardStatementPayment(
        storage,
        payment.id,
        revisedPayment,
        today,
      );
      await deleteCreditCardStatementPayment(storage, debit.id);
    },
    async (storage) => {
      const { debits, bankBalance, selected, older, available } =
        readResults(storage);
      if (
        debits?.length !== 0 ||
        bankBalance !== 10_000n ||
        selected.remainingBalanceInCents !== 30_000n ||
        older.remainingBalanceInCents !== 4_000n ||
        selected.paymentHistory.length !== 0 ||
        older.paymentHistory.length !== 0 ||
        available !== 16_000n
      ) {
        throw new Error(
          "Deleting from bank history must restore the cash and both statement balances after reopening.",
        );
      }
      await deleteCreditCardStatementPayment(storage, payment.id);
    },
  );
}

export function testCreditCardStatementPaymentEditDateAndAccountReopen() {
  const today = "2028-02-09";
  const savings = {
    ...account,
    id: "savings",
    type: "savings",
    registrationOrder: 2,
  } as const;
  const second = { ...sameDayPayment, amountInCents: 7_000 };
  const changes = {
    accountId: savings.id,
    movementDate: firstPayment.movementDate,
    amountInCents: 4_000,
  };

  return testCollectionReopen(
    "lastro-credit-card-statement-payment-date-account-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.accounts
        .insert([account, savings], { optimistic: false })
        .when("settled");
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await saveOneOffCreditCardPurchase(storage.purchases, purchase);
      await saveCreditCardStatementPayment(storage, firstPayment, today);
      await saveCreditCardStatementPayment(storage, second, today);

      const bankDate = new Date(2028, 1, 9, 12);
      const accounts = storage.accounts.toArray;
      const transactions = storage.transactions.toArray;
      if (
        getBankBalanceAfterStatementPayment(
          accounts,
          transactions,
          bankDate,
          { ...changes, accountId: account.id },
          firstPayment.id,
        ) !== -11_000n ||
        getBankBalanceAfterStatementPayment(
          accounts,
          transactions,
          bankDate,
          changes,
          firstPayment.id,
        ) !== -4_000n
      ) {
        throw new Error(
          "The edited payment preview must replace the original debit on the selected funding account.",
        );
      }

      for (const invalid of [
        { ...changes, movementDate: "2028-01-09" },
        { ...changes, movementDate: "2028-02-10" },
        { ...changes, amountInCents: 0 },
        { ...changes, accountId: "missing-account" },
      ]) {
        try {
          await updateCreditCardStatementPayment(
            storage,
            firstPayment.id,
            invalid,
            today,
          );
        } catch (error: unknown) {
          if (error instanceof StatementPaymentInputError) continue;
          throw error;
        }
        throw new Error("An invalid statement payment edit was accepted.");
      }
      const unchanged = readStatement(storage, today).paymentHistory.find(
        ({ id }) => id === firstPayment.id,
      );
      if (
        unchanged?.accountId !== account.id ||
        unchanged.amountInCents !== 3_000 ||
        unchanged.movementDate !== firstPayment.movementDate
      ) {
        throw new Error(
          "Invalid edits must leave the original payment and its debit intact.",
        );
      }

      await updateCreditCardStatementPayment(
        storage,
        firstPayment.id,
        changes,
        today,
      );
      const sameDay = readStatement(storage, today);
      if (
        sameDay.paymentAllocations
          .get(firstPayment.id)
          ?.appliedByMonth.get("2028-02") !== 4_000n ||
        sameDay.paymentAllocations
          .get(second.id)
          ?.appliedByMonth.get("2028-02") !== 6_000n
      ) {
        throw new Error(
          "Correcting a payment must preserve its original same-day order.",
        );
      }

      await updateCreditCardStatementPayment(
        storage,
        firstPayment.id,
        { ...changes, movementDate: "2028-02-08" },
        today,
      );
    },
    (storage) => {
      const statement = readStatement(storage, today);
      const bankDate = new Date(2028, 1, 9, 12);
      const transactions = storage.transactions.toArray;
      const source = getBankStatement({
        accounts: [account],
        transactions,
        recurrences: [],
        today: bankDate,
        requestedMonth: "2028-01",
      });
      const destination = getBankStatement({
        accounts: [savings],
        transactions,
        recurrences: [],
        today: bankDate,
      });
      const debit = destination.summary?.movements[0];
      const balances = getBankOverview(
        storage.accounts.toArray,
        transactions,
        bankDate,
      ).accountBalances;
      const moved = statement.paymentAllocations.get(firstPayment.id);

      if (
        source.summary?.movements.length !== 1 ||
        source.summary.movements[0]?.id !== second.id ||
        destination.summary?.movements.length !== 1 ||
        debit?.id !== firstPayment.id ||
        debit.statementPayment?.cardId !== card.id ||
        debit.statementPayment.statementMonth !== "2028-02" ||
        debit.movementDate !== "2028-02-08" ||
        debit.amountInCents !== 4_000 ||
        balances.get(account.id) !== -7_000n ||
        balances.get(savings.id) !== -4_000n ||
        moved?.appliedByMonth.get("2028-02") !== 3_000n ||
        statement.paymentAllocations
          .get(second.id)
          ?.appliedByMonth.get("2028-02") !== 7_000n ||
        moved.unusedCreditInCents !== 1_000n
      ) {
        throw new Error(
          "Changing the date and account must move the debit and replay the saved payment in its new chronological order.",
        );
      }
    },
  );
}

export function testCreditCardStatementPaymentInterruptedSaveReopen() {
  const beforeClosing = "2028-02-09";
  const closingDay = "2028-02-10";
  const advance = { ...firstPayment, movementDate: beforeClosing };

  function readPending(storage: CreditCardStatementPaymentStorage) {
    const pending = getPendingStatementPayment(
      storage.pending.toArray,
      advance,
    );
    if (
      pending?.id !== advance.id ||
      pending.accountId !== advance.accountId ||
      pending.movementDate !== beforeClosing ||
      pending.openedOn !== beforeClosing ||
      pending.amountInCents !== 3_000
    ) {
      throw new Error(
        "Reopening must restore the same payment attempt and payload.",
      );
    }
    return pending;
  }

  return testCollectionReopen(
    "lastro-statement-payment-interruption-test",
    createPaymentTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await storage.accounts
        .insert(account, { optimistic: false })
        .when("settled");
      await stageCreditCardStatementPayment(
        storage,
        advance,
        closingDay,
        beforeClosing,
      );
    },
    async (storage) => {
      const recovered = readPending(storage);
      if (storage.transactions.toArray.length !== 0) {
        throw new Error("Staging a payment must not yet record a bank debit.");
      }
      const target = getCreditCardStatement(
        card,
        closingDay,
        [],
        advance.statementMonth,
        [],
        [],
        [recovered.statementMonth],
      );
      if (
        target.month !== "2028-02" ||
        target.status !== "Closed" ||
        target.nextMonth !== "2028-03"
      ) {
        throw new Error(
          "The formerly open empty statement must remain reachable while its payment is pending.",
        );
      }
      await submitPendingCreditCardStatementPayment(
        storage,
        recovered,
        closingDay,
      );
    },
    async (storage) => {
      const recovered = readPending(storage);
      await Promise.all([
        submitPendingCreditCardStatementPayment(storage, recovered, closingDay),
        submitPendingCreditCardStatementPayment(storage, recovered, closingDay),
      ]);
      const statement = readStatement(storage, closingDay);
      if (
        storage.transactions.toArray.length !== 1 ||
        statement.month !== advance.statementMonth ||
        statement.paymentHistory[0]?.id !== advance.id ||
        statement.paymentAllocations.get(advance.id)?.unusedCreditInCents !==
          3_000n
      ) {
        throw new Error(
          "Retrying after a debit committed must recover one payment and one bank debit.",
        );
      }
      await acknowledgeCreditCardStatementPayment(storage, recovered);
    },
    async (storage) => {
      if (getPendingStatementPayment(storage.pending.toArray, advance)) {
        throw new Error(
          "Acknowledging the receipt must clear the attempt across reopening.",
        );
      }
      const second = { ...advance, id: "intentional-second-advance" };
      await stageCreditCardStatementPayment(storage, second, closingDay);
      await submitPendingCreditCardStatementPayment(
        storage,
        second,
        closingDay,
      );
      const statement = readStatement(storage, closingDay);
      if (
        storage.transactions.toArray.length !== 2 ||
        statement.paymentHistory.length !== 2 ||
        statement.unusedCreditInCents !== 6_000n
      ) {
        throw new Error(
          "A new intentional save with equal payment details must record a separate debit.",
        );
      }
      await acknowledgeCreditCardStatementPayment(storage, second);
      const draft = { ...advance, id: "uncommitted-edit" };
      await stageCreditCardStatementPayment(storage, draft, closingDay);
      await reopenUnrecordedStatementPayment(storage, draft);
    },
    (storage) => {
      if (
        getPendingStatementPayment(storage.pending.toArray, advance) ||
        storage.transactions.toArray.length !== 2
      ) {
        throw new Error(
          "Reopening an uncommitted payment for editing must clear its attempt without changing the bank debits.",
        );
      }
    },
  );
}
