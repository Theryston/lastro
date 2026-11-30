import {
  getLocalCalendarMonth,
  getLocalDateKey,
} from "../../shared/finance/local-date";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import {
  getBankRecurrenceCharges,
  type BankRecurrence,
  type BankRecurrenceSkip,
} from "./bank-recurrence";

export function getMonthlyFixedCosts(
  recurrences: readonly BankRecurrence[],
  transactions: readonly BankTransaction[],
  today: Date,
  requestedMonth?: string,
  skips?: readonly BankRecurrenceSkip[],
) {
  const month = getLocalCalendarMonth(today, requestedMonth);
  const charges = getBankRecurrenceCharges(recurrences, {
    from: month.firstDate,
    through: month.lastDate,
    today: getLocalDateKey(today),
    transactions,
    skips,
  }).filter(
    ({ status }) =>
      status === "scheduled" || status === "pending" || status === "confirmed",
  );
  const endedRecurrences = recurrences
    .filter(
      (recurrence): recurrence is BankRecurrence & { endedOn: string } =>
        recurrence.endedOn !== undefined,
    )
    .sort(
      (first, second) =>
        second.endedOn.localeCompare(first.endedOn) ||
        first.id.localeCompare(second.id),
    );

  return {
    ...month,
    charges,
    endedRecurrences,
    chargeCount: charges.length,
    totalInCents: charges.reduce(
      (total, { amountInCents }) => total + BigInt(amountInCents),
      0n,
    ),
  };
}
