import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getAppPersistence } from "../../shared/persistence/local-database";
import type {
  BankTransaction,
  BankTransactionInput,
  BankTransactionRecord,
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

export function getBankTransactionCollection() {
  bankTransactionCollection ??= getAppPersistence()
    .then(createBankTransactionCollection)
    .catch((error: unknown) => {
      bankTransactionCollection = undefined;
      throw error;
    });

  return bankTransactionCollection;
}

function validateTransactionKind({
  direction,
  category,
}: BankTransactionInput) {
  const isValid =
    (direction === "credit" && category === "transfers") ||
    (direction === "debit" && isExpenseCategory(category));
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

export function insertBankTransaction<Record extends BankTransactionRecord>(
  transactions: BankTransactionCollection,
  id: string,
  transaction: Record,
) {
  // Recurring and one-off writes share the same registration order.
  const registration = (
    pendingRegistrations.get(transactions) ?? Promise.resolve()
  ).then(async () => {
    validateTransactionKind(transaction);
    await transactions.preload();

    const lastRegistrationOrder = transactions.toArray.reduce(
      (latest, movement) => Math.max(latest, movement.registrationOrder),
      0,
    );
    const registered = {
      ...transaction,
      id,
      registrationOrder: lastRegistrationOrder + 1,
    };
    await transactions
      .insert(registered, { optimistic: false })
      .when("settled");
    return registered;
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
