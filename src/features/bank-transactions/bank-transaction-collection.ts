import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getAppPersistence } from "../../shared/persistence/local-database";
import type {
  BankTransaction,
  BankTransactionInput,
  BankTransactionRecord,
  OrdinaryBankTransactionRecord,
  StatementPaymentDebitInput,
} from "./bank-transaction";

export function createBankTransactionCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<BankTransaction, string>({
      id: "bank-transactions",
      getKey: (transaction) => transaction.id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

export type BankTransactionCollection = ReturnType<
  typeof createBankTransactionCollection
>;

let bankTransactionCollection: Promise<BankTransactionCollection> | undefined;
const pendingRecovery = new WeakMap<BankTransactionCollection, Promise<void>>();

export function getBankTransactionCollection() {
  bankTransactionCollection ??= getAppPersistence()
    .then(createBankTransactionCollection)
    .catch((error: unknown) => {
      bankTransactionCollection = undefined;
      throw error;
    });

  return bankTransactionCollection;
}

export function preloadBankTransactions(
  transactions: BankTransactionCollection,
) {
  const recovery = pendingRecovery.get(transactions);
  if (recovery) return recovery;
  if (transactions.status !== "crashed") return transactions.preload();

  const restart = transactions
    .cleanup()
    .then(() => transactions.preload())
    .finally(() => pendingRecovery.delete(transactions));
  pendingRecovery.set(transactions, restart);
  return restart;
}

function validateTransactionKind({
  direction,
  category,
  statementPayment,
}: BankTransactionRecord) {
  const isValid =
    (direction === "credit" && category === "transfers") ||
    (direction === "debit" &&
      (statementPayment
        ? category === undefined
        : isExpenseCategory(category)));
  if (!isValid)
    throw new Error("This category is invalid for the transaction type.");
}

export async function updateBankTransaction(
  transactions: BankTransactionCollection,
  id: string,
  changes: BankTransactionInput,
) {
  validateTransactionKind(changes);
  await transactions.preload();
  await transactions
    .update(id, { optimistic: false }, (transaction) => {
      if (transaction.statementPayment) {
        throw new Error(
          "Use the statement payment editor to change this payment.",
        );
      }
      if (transaction.recurrenceCharge) {
        throw new Error(
          "Use the recurring debit date editor to change this transaction.",
        );
      }
      if (transaction.direction !== changes.direction) {
        throw new Error("A saved transaction's type cannot change.");
      }
      transaction.accountId = changes.accountId;
      transaction.amountInCents = changes.amountInCents;
      transaction.description = changes.description;
      transaction.category = changes.category;
      transaction.movementDate = changes.movementDate;
    })
    .when("settled");
}

export async function registerBankTransaction(
  id: string,
  transaction: BankTransactionInput,
) {
  await insertBankTransaction(
    await getBankTransactionCollection(),
    id,
    transaction,
  );
}

const pendingRegistrations = new WeakMap<
  BankTransactionCollection,
  Promise<void>
>();

function registerBankMovement<Record extends BankTransactionRecord>(
  transactions: BankTransactionCollection,
  id: string,
  transaction: Record,
) {
  const lastRegistrationOrder = transactions.toArray.reduce(
    (latest, movement) => Math.max(latest, movement.registrationOrder),
    0,
  );
  const registered = {
    ...transaction,
    id,
    registrationOrder: lastRegistrationOrder + 1,
  };
  return transactions
    .insert(registered, { optimistic: false })
    .when("settled")
    .then(() => registered);
}

function registerBankTransactionInOrder<Result>(
  transactions: BankTransactionCollection,
  write: () => Promise<Result>,
) {
  const registration = (
    pendingRegistrations.get(transactions) ?? Promise.resolve()
  ).then(async () => {
    await preloadBankTransactions(transactions);
    return write();
  });

  pendingRegistrations.set(
    transactions,
    registration.then(
      () => {},
      () => {},
    ),
  );
  return registration;
}

export function insertBankTransaction<
  Record extends OrdinaryBankTransactionRecord,
>(transactions: BankTransactionCollection, id: string, transaction: Record) {
  validateTransactionKind(transaction);
  return registerBankTransactionInOrder(transactions, () =>
    registerBankMovement(transactions, id, transaction),
  );
}

export function insertStatementPaymentDebit(
  transactions: BankTransactionCollection,
  id: string,
  debit: StatementPaymentDebitInput,
  validate: () => void,
) {
  return registerBankTransactionInOrder(transactions, async () => {
    const existing = transactions.get(id);
    if (existing) {
      const { cardId, statementMonth } = debit.statementPayment;
      if (
        existing.statementPayment?.cardId !== cardId ||
        existing.statementPayment.statementMonth !== statementMonth ||
        existing.accountId !== debit.accountId ||
        existing.movementDate !== debit.movementDate ||
        existing.amountInCents !== debit.amountInCents
      ) {
        throw new Error("This payment ID is already in use.");
      }
      return;
    }

    validate();
    await registerBankMovement(transactions, id, debit);
  });
}
