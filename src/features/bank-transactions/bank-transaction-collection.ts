import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  getCategoryCollectionForPersistence,
  requireActiveCategory,
  runCategoryAssignment,
  type CategoryCollection,
} from "../categories/category-collection";
import type {
  BankTransaction,
  BankTransactionInput,
  BankTransactionRecord,
  OrdinaryBankTransactionRecord,
  StatementPaymentDebit,
  StatementPaymentDebitChanges,
  StatementPaymentDebitInput,
} from "./bank-transaction";

type BankTransactionUtils = {
  getCategories: () => CategoryCollection;
};

export function createBankTransactionCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<
      BankTransaction,
      string,
      never,
      BankTransactionUtils
    >({
      id: "bank-transactions",
      getKey: (transaction) => transaction.id,
      persistence,
      schemaVersion: 1,
      utils: {
        getCategories: () => getCategoryCollectionForPersistence(persistence),
      },
    }),
  );
}

export type BankTransactionCollection = ReturnType<
  typeof createBankTransactionCollection
>;

let bankTransactionCollection: Promise<BankTransactionCollection> | undefined;
export function getBankTransactionCollection() {
  bankTransactionCollection ??= getAppPersistence()
    .then(createBankTransactionCollection)
    .catch((error: unknown) => {
      bankTransactionCollection = undefined;
      throw error;
    });

  return bankTransactionCollection;
}

export function updateBankTransaction(
  transactions: BankTransactionCollection,
  id: string,
  changes: BankTransactionInput,
) {
  const categories = transactions.utils.getCategories();
  const update = () =>
    writeBankMovementInOrder(transactions, async () => {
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
          if (transaction.category !== changes.category) {
            requireActiveCategory(categories, changes.category);
            transaction.category = changes.category;
          }
          transaction.accountId = changes.accountId;
          transaction.amountInCents = changes.amountInCents;
          transaction.description = changes.description;
          transaction.movementDate = changes.movementDate;
        })
        .when("settled");
    });

  return changes.category === undefined
    ? update()
    : runCollectionCommand(categories, update);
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

const pendingMovementWrites = new WeakMap<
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

function writeBankMovementInOrder<Result>(
  transactions: BankTransactionCollection,
  write: () => Promise<Result>,
) {
  const operation = (
    pendingMovementWrites.get(transactions) ?? Promise.resolve()
  ).then(async () => {
    await preloadRecoverableCollection(transactions);
    return write();
  });

  pendingMovementWrites.set(
    transactions,
    operation.then(
      () => {},
      () => {},
    ),
  );
  return operation;
}

export function insertBankTransaction<
  Record extends OrdinaryBankTransactionRecord,
>(transactions: BankTransactionCollection, id: string, transaction: Record) {
  const write = () =>
    writeBankMovementInOrder(transactions, () =>
      registerBankMovement(transactions, id, transaction),
    );
  if (transaction.recurrenceCharge) return write();
  return runCategoryAssignment(
    transactions.utils.getCategories(),
    transaction.category,
    write,
  );
}

export function insertStatementPaymentDebit(
  transactions: BankTransactionCollection,
  id: string,
  debit: StatementPaymentDebitInput,
  validate: () => void,
) {
  return writeBankMovementInOrder(transactions, async () => {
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

export function updateStatementPaymentDebit(
  transactions: BankTransactionCollection,
  id: string,
  changes: StatementPaymentDebitChanges,
  validate: (payment: StatementPaymentDebit) => void,
) {
  return writeBankMovementInOrder(transactions, async () => {
    const existing = transactions.get(id);
    if (!existing?.statementPayment) return false;
    validate(existing);

    const { accountId, movementDate, amountInCents } = changes;
    if (
      existing.accountId !== accountId ||
      existing.movementDate !== movementDate ||
      existing.amountInCents !== amountInCents
    ) {
      await transactions
        .update(id, { optimistic: false }, (payment) => {
          payment.accountId = accountId;
          payment.movementDate = movementDate;
          payment.amountInCents = amountInCents;
        })
        .when("settled");
    }

    return true;
  });
}

export function deleteStatementPaymentDebit(
  transactions: BankTransactionCollection,
  id: string,
) {
  return writeBankMovementInOrder(transactions, async () => {
    const transaction = transactions.get(id);
    if (!transaction) return;
    if (!transaction.statementPayment) {
      throw new Error("This transaction is not a statement payment.");
    }
    await transactions.delete(id, { optimistic: false }).when("settled");
  });
}
