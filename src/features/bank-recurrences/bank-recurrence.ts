import type { ExpenseCategory } from "../../shared/finance/expense-category";
import { isLocalDateKey } from "../../shared/finance/local-date";
import {
  getRecurrenceDates,
  type RecurrenceFrequency,
} from "../../shared/finance/recurrence-calendar";
import type {
  BankRecurrenceChargeLink,
  BankTransaction,
} from "../bank-transactions/bank-transaction";

export {
  getRecurrenceFrequencyLabel as getBankRecurrenceFrequencyLabel,
  isRecurrenceFrequency as isBankRecurrenceFrequency,
  type RecurrenceFrequency as BankRecurrenceFrequency,
} from "../../shared/finance/recurrence-calendar";

export const bankRecurrenceStatusLabels = {
  scheduled: "Scheduled",
  pending: "Pending",
  confirmed: "Confirmed",
  skipped: "Skipped",
  cancelled: "Cancelled",
} as const;

export type BankRecurrenceInput = {
  accountId: string;
  description: string;
  category: ExpenseCategory;
  amountInCents: number;
  frequency: RecurrenceFrequency;
  firstScheduledDate: string;
};

export type BankRecurrence = BankRecurrenceInput & {
  id: string;
  endedOn?: string;
};

export type BankRecurrenceSkip = BankRecurrenceChargeLink & {
  id: string;
  category: ExpenseCategory;
};

export type BankRecurrenceCharge = Omit<
  BankRecurrenceInput,
  "firstScheduledDate"
> & {
  recurrenceId: string;
  scheduledDate: string;
} & (
    | { status: "scheduled" | "pending" }
    | { status: "confirmed"; transactionId: string; movementDate: string }
    | { status: "skipped" | "cancelled" }
  );

export function isOpenBankRecurrenceCharge(
  charge: BankRecurrenceCharge | undefined,
): charge is Extract<
  BankRecurrenceCharge,
  { status: "scheduled" | "pending" }
> {
  return charge?.status === "scheduled" || charge?.status === "pending";
}

export function isBankRecurrenceDateAfterEnd(
  recurrence: BankRecurrence,
  scheduledDate: string,
) {
  return recurrence.endedOn !== undefined && scheduledDate > recurrence.endedOn;
}

export function canReopenBankRecurrenceCharge(
  recurrence: BankRecurrence,
  charge: BankRecurrenceCharge | undefined,
) {
  return (
    charge?.status === "skipped" &&
    !isBankRecurrenceDateAfterEnd(recurrence, charge.scheduledDate)
  );
}

export function getBankRecurrenceDebitId({
  recurrenceId,
  scheduledDate,
}: BankRecurrenceChargeLink) {
  return `bank-recurrence:${recurrenceId}:${scheduledDate}`;
}

export function getBankRecurrenceSkipId({
  recurrenceId,
  scheduledDate,
}: BankRecurrenceChargeLink) {
  return `${recurrenceId}:${scheduledDate}`;
}

type ChargeRange = {
  from: string;
  through: string;
  today: string;
  transactions?: readonly BankTransaction[];
  skips?: readonly BankRecurrenceSkip[];
};

function getConfirmedDebits(transactions: readonly BankTransaction[]) {
  return new Map(
    transactions
      .filter((transaction) => transaction.recurrenceCharge)
      .map((debit) => [debit.id, debit]),
  );
}

function getSkippedCharges(skips: readonly BankRecurrenceSkip[]) {
  return new Map(skips.map((skip) => [skip.id, skip]));
}

export function getBankRecurrenceCharges(
  recurrences: readonly BankRecurrence[],
  range: ChargeRange,
): BankRecurrenceCharge[] {
  const { from, through, today, transactions = [], skips = [] } = range;
  if (
    from > through ||
    !isLocalDateKey(from) ||
    !isLocalDateKey(through) ||
    !isLocalDateKey(today)
  ) {
    return [];
  }

  const charges: BankRecurrenceCharge[] = [];
  const confirmedDebits = getConfirmedDebits(transactions);
  const skippedCharges = getSkippedCharges(skips);
  for (const recurrence of recurrences) {
    for (const date of getRecurrenceDates(recurrence, from)) {
      if (date > through) break;
      charges.push(
        getCharge(recurrence, date, today, confirmedDebits, skippedCharges),
      );
    }
  }
  return charges.sort(
    (first, second) =>
      first.scheduledDate.localeCompare(second.scheduledDate) ||
      first.recurrenceId.localeCompare(second.recurrenceId),
  );
}

export function getBankRecurrenceCharge(
  recurrence: BankRecurrence,
  scheduledDate: string,
  today: string,
  transactions?: readonly BankTransaction[],
  skips?: readonly BankRecurrenceSkip[],
): BankRecurrenceCharge | undefined {
  return getBankRecurrenceCharges([recurrence], {
    from: scheduledDate,
    through: scheduledDate,
    today,
    transactions,
    skips,
  })[0];
}

export function getNextBankRecurrenceCharge(
  recurrence: BankRecurrence,
  today: string,
  transactions: readonly BankTransaction[] = [],
  skips: readonly BankRecurrenceSkip[] = [],
) {
  if (!isLocalDateKey(today)) return undefined;

  const confirmedDebits = getConfirmedDebits(transactions);
  const skippedCharges = getSkippedCharges(skips);
  for (const date of getRecurrenceDates(recurrence, today)) {
    if (isBankRecurrenceDateAfterEnd(recurrence, date)) return undefined;
    if (date === today) continue;

    const charge = getCharge(
      recurrence,
      date,
      today,
      confirmedDebits,
      skippedCharges,
    );
    if (charge.status === "scheduled") return charge;
  }
}

export function getBankRecurrenceHistory(
  recurrence: BankRecurrence,
  today: string,
  transactions: readonly BankTransaction[],
  through: string,
  skips: readonly BankRecurrenceSkip[] = [],
) {
  const lastConfirmedDate = transactions.reduce(
    (latest, { recurrenceCharge }) => {
      if (
        recurrenceCharge?.recurrenceId === recurrence.id &&
        recurrenceCharge.scheduledDate > latest
      ) {
        return recurrenceCharge.scheduledDate;
      }
      return latest;
    },
    through,
  );
  const lastOutcomeDate = skips.reduce(
    (latest, { recurrenceId, scheduledDate }) =>
      recurrenceId === recurrence.id && scheduledDate > latest
        ? scheduledDate
        : latest,
    lastConfirmedDate,
  );

  return getBankRecurrenceCharges([recurrence], {
    from: recurrence.firstScheduledDate,
    through: lastOutcomeDate,
    today,
    transactions,
    skips,
  }).filter(
    (charge) =>
      charge.status !== "cancelled" &&
      (charge.scheduledDate <= through ||
        charge.status === "confirmed" ||
        charge.status === "skipped"),
  );
}

function getCharge(
  recurrence: BankRecurrence,
  scheduledDate: string,
  today: string,
  confirmedDebits: ReadonlyMap<string, BankTransaction>,
  skippedCharges: ReadonlyMap<string, BankRecurrenceSkip>,
): BankRecurrenceCharge {
  const link = { recurrenceId: recurrence.id, scheduledDate };
  const debit = confirmedDebits.get(getBankRecurrenceDebitId(link));
  const charge = {
    ...link,
    accountId: recurrence.accountId,
    description: recurrence.description,
    category: recurrence.category,
    amountInCents: recurrence.amountInCents,
    frequency: recurrence.frequency,
  };
  if (debit?.direction === "debit") {
    return {
      ...charge,
      accountId: debit.accountId,
      description: debit.description,
      category: debit.category,
      amountInCents: debit.amountInCents,
      status: "confirmed",
      transactionId: debit.id,
      movementDate: debit.movementDate,
    };
  }
  const skip = skippedCharges.get(getBankRecurrenceSkipId(link));
  if (skip) return { ...charge, category: skip.category, status: "skipped" };
  if (isBankRecurrenceDateAfterEnd(recurrence, scheduledDate)) {
    return { ...charge, status: "cancelled" };
  }

  return { ...charge, status: scheduledDate > today ? "scheduled" : "pending" };
}
