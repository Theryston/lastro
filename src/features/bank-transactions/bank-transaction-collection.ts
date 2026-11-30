import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { isExpenseCategory } from "../../shared/finance/expense-category";
import { getAppPersistence } from "../../shared/persistence/local-database";
import type { BankTransaction, BankTransactionInput } from "./bank-transaction";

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

let bankTransactionCollection:
  Promise<ReturnType<typeof createBankTransactionCollection>> | undefined;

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
  transactions: ReturnType<typeof createBankTransactionCollection>,
  id: string,
  changes: BankTransactionInput,
) {
  validateTransactionKind(changes);
  await transactions.preload();
  await transactions
    .update(id, { optimistic: false }, (transaction) => {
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
  validateTransactionKind(transaction);
  const transactions = await getBankTransactionCollection();
  await transactions.preload();

  const lastRegistrationOrder = transactions.toArray.reduce(
    (latest, movement) => Math.max(latest, movement.registrationOrder),
    0,
  );

  await transactions
    .insert({
      ...transaction,
      id,
      registrationOrder: lastRegistrationOrder + 1,
    })
    .when("settled");
}
