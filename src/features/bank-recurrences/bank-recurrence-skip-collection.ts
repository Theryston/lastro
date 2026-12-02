import { createCollection } from "@tanstack/db";
import { persistedCollectionOptions } from "@tanstack/expo-db-sqlite-persistence";

import { getLocalDateKey } from "../../shared/finance/local-date";
import { getAppPersistence } from "../../shared/persistence/local-database";
import type { BankRecurrenceChargeLink } from "../bank-transactions/bank-transaction";
import type { BankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { runCategoryRecurrenceCommand } from "../categories/category-collection";
import {
  canReopenBankRecurrenceCharge,
  getBankRecurrenceCharge,
  getBankRecurrenceDebitId,
  getBankRecurrenceSkipId,
  isOpenBankRecurrenceCharge,
  type BankRecurrenceSkip,
} from "./bank-recurrence";
import type { BankRecurrenceCollection } from "./bank-recurrence-collection";

export function createBankRecurrenceSkipCollection(
  persistence: Awaited<ReturnType<typeof getAppPersistence>>,
) {
  return createCollection(
    persistedCollectionOptions<BankRecurrenceSkip, string>({
      id: "bank-recurrence-skips",
      getKey: ({ id }) => id,
      persistence,
      schemaVersion: 1,
    }),
  );
}

export type BankRecurrenceSkipCollection = ReturnType<
  typeof createBankRecurrenceSkipCollection
>;

let bankRecurrenceSkipCollection:
  Promise<BankRecurrenceSkipCollection> | undefined;

export function getBankRecurrenceSkipCollection() {
  bankRecurrenceSkipCollection ??= getAppPersistence()
    .then(createBankRecurrenceSkipCollection)
    .catch((error: unknown) => {
      bankRecurrenceSkipCollection = undefined;
      throw error;
    });

  return bankRecurrenceSkipCollection;
}

export function skipBankRecurrenceCharge(
  recurrences: BankRecurrenceCollection,
  transactions: BankTransactionCollection,
  skips: BankRecurrenceSkipCollection,
  link: BankRecurrenceChargeLink,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    await Promise.all([transactions.preload(), skips.preload()]);

    const { recurrenceId, scheduledDate } = link;
    const id = getBankRecurrenceSkipId(link);
    const recurrence = recurrences.get(recurrenceId);
    if (recurrence?.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
    const charge =
      recurrence && getBankRecurrenceCharge(recurrence, scheduledDate, today);
    if (
      !isOpenBankRecurrenceCharge(charge) ||
      transactions.has(getBankRecurrenceDebitId(link)) ||
      skips.has(id)
    ) {
      throw new Error("This charge cannot be skipped.");
    }

    await skips
      .insert(
        { id, recurrenceId, scheduledDate, category: charge.category },
        { optimistic: false },
      )
      .when("settled");
  });
}

export function reopenBankRecurrenceCharge(
  recurrences: BankRecurrenceCollection,
  transactions: BankTransactionCollection,
  skips: BankRecurrenceSkipCollection,
  link: BankRecurrenceChargeLink,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    await Promise.all([transactions.preload(), skips.preload()]);

    const { recurrenceId, scheduledDate } = link;
    const id = getBankRecurrenceSkipId(link);
    const recurrence = recurrences.get(recurrenceId);
    if (recurrence?.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
    if (!recurrence || transactions.has(getBankRecurrenceDebitId(link))) {
      throw new Error("This charge cannot be reopened.");
    }
    const skip = skips.get(id);
    const charge = getBankRecurrenceCharge(
      recurrence,
      scheduledDate,
      today,
      undefined,
      skip ? [skip] : [],
    );
    if (!canReopenBankRecurrenceCharge(recurrence, charge)) {
      throw new Error("This charge cannot be reopened.");
    }

    await skips.delete(id, { optimistic: false }).when("settled");
  });
}
