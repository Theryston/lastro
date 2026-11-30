import type { ExpenseCategory } from "../../shared/finance/expense-category";
import { isLocalDateKey } from "../../shared/finance/local-date";
import type {
  BankRecurrenceChargeLink,
  BankTransaction,
} from "../bank-transactions/bank-transaction";

const frequencyLabels = {
  weekly: "Weekly",
  monthly: "Monthly",
  annual: "Annual",
} as const;

export type BankRecurrenceFrequency = keyof typeof frequencyLabels;

export function isBankRecurrenceFrequency(
  value: string,
): value is BankRecurrenceFrequency {
  return Object.hasOwn(frequencyLabels, value);
}

export function getBankRecurrenceFrequencyLabel(
  frequency: BankRecurrenceFrequency,
) {
  return frequencyLabels[frequency];
}

export const bankRecurrenceFrequencyOptions = Object.keys(frequencyLabels)
  .filter(isBankRecurrenceFrequency)
  .map((frequency) => ({
    value: frequency,
    label: getBankRecurrenceFrequencyLabel(frequency),
  }));

export const bankRecurrenceStatusLabels = {
  scheduled: "Scheduled",
  pending: "Pending",
  confirmed: "Confirmed",
} as const;

export type BankRecurrenceInput = {
  accountId: string;
  description: string;
  category: ExpenseCategory;
  amountInCents: number;
  frequency: BankRecurrenceFrequency;
  firstScheduledDate: string;
};

export type BankRecurrence = BankRecurrenceInput & { id: string };

export type BankRecurrenceCharge = Omit<
  BankRecurrenceInput,
  "firstScheduledDate"
> & {
  recurrenceId: string;
  scheduledDate: string;
} & (
    | { status: "scheduled" | "pending" }
    | { status: "confirmed"; transactionId: string; movementDate: string }
  );

export function getBankRecurrenceDebitId({
  recurrenceId,
  scheduledDate,
}: BankRecurrenceChargeLink) {
  return `bank-recurrence:${recurrenceId}:${scheduledDate}`;
}

type ChargeRange = {
  from: string;
  through: string;
  today: string;
  transactions?: readonly BankTransaction[];
};

function getConfirmedDebits(transactions: readonly BankTransaction[]) {
  return new Map(
    transactions
      .filter((transaction) => transaction.recurrenceCharge)
      .map((debit) => [debit.id, debit]),
  );
}

export function getBankRecurrenceCharges(
  recurrences: readonly BankRecurrence[],
  range: ChargeRange,
): BankRecurrenceCharge[] {
  const { from, through, today, transactions = [] } = range;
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
  const rangeStart = toCalendarDate(from);
  for (const recurrence of recurrences) {
    const anchor = toCalendarDate(recurrence.firstScheduledDate);
    const firstIndex = getFirstIndex(anchor, rangeStart, recurrence.frequency);
    for (let index = firstIndex; ; index++) {
      const date = getScheduledDate(anchor, index, recurrence.frequency);
      if (!date || date > through) break;
      if (date >= from)
        charges.push(getCharge(recurrence, date, today, confirmedDebits));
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
) {
  return getBankRecurrenceCharges([recurrence], {
    from: scheduledDate,
    through: scheduledDate,
    today,
    transactions,
  })[0];
}

export function getNextBankRecurrenceCharge(
  recurrence: BankRecurrence,
  today: string,
  transactions: readonly BankTransaction[] = [],
) {
  if (!isLocalDateKey(today)) return undefined;

  const confirmedDebits = getConfirmedDebits(transactions);
  const anchor = toCalendarDate(recurrence.firstScheduledDate);
  const firstIndex = getFirstIndex(
    anchor,
    toCalendarDate(today),
    recurrence.frequency,
  );
  for (let index = firstIndex; ; index++) {
    const date = getScheduledDate(anchor, index, recurrence.frequency);
    if (!date) return undefined;
    if (date <= today) continue;

    const charge = getCharge(recurrence, date, today, confirmedDebits);
    if (charge.status === "scheduled") return charge;
  }
}

export function getBankRecurrenceHistory(
  recurrence: BankRecurrence,
  today: string,
  transactions: readonly BankTransaction[],
  through: string,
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

  return getBankRecurrenceCharges([recurrence], {
    from: recurrence.firstScheduledDate,
    through: lastConfirmedDate,
    today,
    transactions,
  }).filter(
    (charge) =>
      charge.scheduledDate <= through || charge.status === "confirmed",
  );
}

function getCharge(
  recurrence: BankRecurrence,
  scheduledDate: string,
  today: string,
  confirmedDebits: ReadonlyMap<string, BankTransaction>,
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
  return debit?.direction === "debit"
    ? {
        ...charge,
        accountId: debit.accountId,
        description: debit.description,
        category: debit.category,
        amountInCents: debit.amountInCents,
        status: "confirmed",
        transactionId: debit.id,
        movementDate: debit.movementDate,
      }
    : { ...charge, status: scheduledDate > today ? "scheduled" : "pending" };
}

const weeklyInterval = 7 * 24 * 60 * 60 * 1000;

function toCalendarDate(date: string) {
  // The keys already represent local calendar days. UTC keeps the arithmetic independent of DST.
  return new Date(`${date}T00:00:00Z`);
}

function getFirstIndex(
  anchor: Date,
  from: Date,
  frequency: BankRecurrenceFrequency,
) {
  const yearsApart = from.getUTCFullYear() - anchor.getUTCFullYear();
  if (frequency === "annual") return Math.max(0, yearsApart);
  if (frequency === "monthly") {
    const monthsApart =
      yearsApart * 12 + from.getUTCMonth() - anchor.getUTCMonth();
    return Math.max(0, monthsApart);
  }
  return Math.max(
    0,
    Math.floor((from.getTime() - anchor.getTime()) / weeklyInterval),
  );
}

function getScheduledDate(
  anchor: Date,
  index: number,
  frequency: BankRecurrenceFrequency,
) {
  const date = new Date(anchor);
  if (frequency === "weekly") {
    date.setTime(anchor.getTime() + index * weeklyInterval);
  } else {
    const year = anchor.getUTCFullYear() + (frequency === "annual" ? index : 0);
    const month = anchor.getUTCMonth() + (frequency === "monthly" ? index : 0);
    date.setUTCFullYear(year, month + 1, 0);
    date.setUTCDate(Math.min(anchor.getUTCDate(), date.getUTCDate()));
  }
  if (date.getUTCFullYear() > 9999) return undefined;
  return date.toISOString().slice(0, 10);
}
