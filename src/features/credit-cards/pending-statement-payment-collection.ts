import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getAppPersistence } from "../../shared/persistence/local-database";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import type { StatementPaymentLink } from "../bank-transactions/bank-transaction";
import type { CreditCardStatementPaymentInput } from "./credit-card-statement-payment";

type PendingStatementPayment = CreditCardStatementPaymentInput & {
  openedOn: string;
};

export function getPendingStatementPaymentKey({
  cardId,
  statementMonth,
}: StatementPaymentLink) {
  return JSON.stringify([cardId, statementMonth]);
}

export function getPendingStatementPayment(
  attempts: readonly PendingStatementPayment[],
  { cardId, statementMonth }: StatementPaymentLink,
) {
  return attempts.find(
    (attempt) =>
      attempt.cardId === cardId && attempt.statementMonth === statementMonth,
  );
}

export function createPendingStatementPaymentCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<PendingStatementPayment, string>({
      id: "pending-statement-payments",
      getKey: getPendingStatementPaymentKey,
      persistence,
      schemaVersion: 1,
    }),
  );
}

let pendingCollection:
  | Promise<ReturnType<typeof createPendingStatementPaymentCollection>>
  | undefined;

export function getPendingStatementPaymentCollection() {
  pendingCollection ??= getAppPersistence()
    .then(createPendingStatementPaymentCollection)
    .catch((error: unknown) => {
      pendingCollection = undefined;
      throw error;
    });
  return pendingCollection;
}

async function getReadablePendingStatementPaymentCollection() {
  const pending = await getPendingStatementPaymentCollection();
  await preloadRecoverableCollection(pending);
  return pending;
}

export function usePendingStatementPayments() {
  return useCollectionItems(
    getReadablePendingStatementPaymentCollection,
    "Lastro could not load pending statement payments.",
  );
}
