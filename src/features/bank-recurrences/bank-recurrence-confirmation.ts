import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import type { BankRecurrenceChargeLink } from "../bank-transactions/bank-transaction";
import {
  insertBankTransaction,
  type BankTransactionCollection,
} from "../bank-transactions/bank-transaction-collection";
import {
  getBankRecurrenceCharge,
  getBankRecurrenceDebitId,
} from "./bank-recurrence";
import {
  runBankRecurrenceCommand,
  type BankRecurrenceCollection,
} from "./bank-recurrence-collection";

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
  {
    recurrenceId,
    scheduledDate,
    movementDate,
  }: BankRecurrenceChargeLink & { movementDate: string },
  today = getLocalDateKey(),
) {
  return runBankRecurrenceCommand(recurrences, async () => {
    await transactions.preload();

    const link = { recurrenceId, scheduledDate };
    const id = getBankRecurrenceDebitId(link);
    const saved = transactions.get(id);
    if (saved?.recurrenceCharge) return saved;

    const recurrence = recurrences.get(recurrenceId);
    const charge =
      recurrence && getBankRecurrenceCharge(recurrence, scheduledDate, today);
    if (charge?.status !== "scheduled" && charge?.status !== "pending") {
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
