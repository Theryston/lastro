import type { ExpenseCategory } from "../../shared/finance/expense-category";
import { isLocalDateKey } from "../../shared/finance/local-date";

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
  status: keyof typeof bankRecurrenceStatusLabels;
};

export function getBankRecurrenceCharges(
  recurrences: readonly BankRecurrence[],
  range: { from: string; through: string; today: string },
): BankRecurrenceCharge[] {
  const { from, through, today } = range;
  if (
    from > through ||
    !isLocalDateKey(from) ||
    !isLocalDateKey(through) ||
    !isLocalDateKey(today)
  ) {
    return [];
  }

  const charges: BankRecurrenceCharge[] = [];
  const rangeStart = toCalendarDate(from);
  for (const recurrence of recurrences) {
    const anchor = toCalendarDate(recurrence.firstScheduledDate);
    const firstIndex = getFirstIndex(anchor, rangeStart, recurrence.frequency);
    for (let index = firstIndex; ; index++) {
      const date = getScheduledDate(anchor, index, recurrence.frequency);
      if (!date || date > through) break;
      if (date >= from) charges.push(getCharge(recurrence, date, today));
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
) {
  return getBankRecurrenceCharges([recurrence], {
    from: scheduledDate,
    through: scheduledDate,
    today,
  })[0];
}

export function getNextBankRecurrenceCharge(
  recurrence: BankRecurrence,
  today: string,
) {
  if (!isLocalDateKey(today)) return undefined;

  const anchor = toCalendarDate(recurrence.firstScheduledDate);
  const index = getFirstIndex(
    anchor,
    toCalendarDate(today),
    recurrence.frequency,
  );
  let date = getScheduledDate(anchor, index, recurrence.frequency);
  if (date && date <= today) {
    date = getScheduledDate(anchor, index + 1, recurrence.frequency);
  }
  return date ? getCharge(recurrence, date, today) : undefined;
}

function getCharge(
  recurrence: BankRecurrence,
  scheduledDate: string,
  today: string,
): BankRecurrenceCharge {
  return {
    recurrenceId: recurrence.id,
    accountId: recurrence.accountId,
    description: recurrence.description,
    category: recurrence.category,
    amountInCents: recurrence.amountInCents,
    frequency: recurrence.frequency,
    scheduledDate,
    status: scheduledDate > today ? "scheduled" : "pending",
  };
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
