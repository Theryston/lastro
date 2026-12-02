import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import type { BankRecurrenceChargeLink } from "../bank-transactions/bank-transaction";
import {
  insertBankTransaction,
  type BankTransactionCollection,
} from "../bank-transactions/bank-transaction-collection";
import { runCategoryRecurrenceCommand } from "../categories/category-collection";
import {
  getBankRecurrenceCharge,
  getBankRecurrenceDebitId,
  getBankRecurrenceSkipId,
  isOpenBankRecurrenceCharge,
} from "./bank-recurrence";
import type { BankRecurrenceCollection } from "./bank-recurrence-collection";
import type { BankRecurrenceSkipCollection } from "./bank-recurrence-skip-collection";

export function isBankRecurrenceDebitDate(movementDate: string, today: string) {
  return (
    isLocalDateKey(movementDate) &&
    isLocalDateKey(today) &&
    movementDate <= today
  );
}

export function confirmBankRecurrenceCharge(
  recurrences: BankRecurrenceCollection,
  transactions: BankTransactionCollection,
  skips: BankRecurrenceSkipCollection,
  {
    recurrenceId,
    scheduledDate,
    movementDate,
  }: BankRecurrenceChargeLink & { movementDate: string },
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    await Promise.all([transactions.preload(), skips.preload()]);

    const link = { recurrenceId, scheduledDate };
    const id = getBankRecurrenceDebitId(link);
    const saved = transactions.get(id);
    if (saved?.recurrenceCharge) return saved;

    const recurrence = recurrences.get(recurrenceId);
    if (recurrence?.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
    const charge =
      recurrence && getBankRecurrenceCharge(recurrence, scheduledDate, today);
    if (
      !isOpenBankRecurrenceCharge(charge) ||
      skips.has(getBankRecurrenceSkipId(link))
    ) {
      throw new Error("This charge cannot be confirmed.");
    }
    if (!isBankRecurrenceDebitDate(movementDate, today)) {
      throw new Error("Enter a valid debit date on or before today.");
    }

    return insertBankTransaction(transactions, id, {
      direction: "debit",
      recurrenceCharge: link,
      accountId: charge.accountId,
      description: charge.description,
      category: charge.category,
      amountInCents: charge.amountInCents,
      movementDate,
    });
  });
}

export function correctBankRecurrenceDebitDate(
  recurrences: BankRecurrenceCollection,
  transactions: BankTransactionCollection,
  transactionId: string,
  movementDate: string,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    await transactions.preload();

    const saved = transactions.get(transactionId);
    if (!saved?.recurrenceCharge) {
      throw new Error("This recurring debit could not be found.");
    }
    if (!isBankRecurrenceDebitDate(movementDate, today)) {
      throw new Error("Enter a valid debit date on or before today.");
    }
    if (saved.movementDate === movementDate) return;

    await transactions
      .update(transactionId, { optimistic: false }, (debit) => {
        debit.movementDate = movementDate;
      })
      .when("settled");
  });
}

export function undoBankRecurrenceConfirmation(
  recurrences: BankRecurrenceCollection,
  transactions: BankTransactionCollection,
  transactionId: string,
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    await transactions.preload();

    const saved = transactions.get(transactionId);
    if (!saved) return;
    if (!saved.recurrenceCharge) {
      throw new Error("This transaction is not a recurring debit.");
    }

    await transactions
      .delete(transactionId, { optimistic: false })
      .when("settled");
  });
}
