import { isLocalDateKey } from "./local-date";

const frequencyLabels = {
  weekly: "Weekly",
  monthly: "Monthly",
  annual: "Annual",
} as const;

export type RecurrenceFrequency = keyof typeof frequencyLabels;

export function isRecurrenceFrequency(
  value: string,
): value is RecurrenceFrequency {
  return Object.hasOwn(frequencyLabels, value);
}

export function getRecurrenceFrequencyLabel(frequency: RecurrenceFrequency) {
  return frequencyLabels[frequency];
}

export const recurrenceFrequencyOptions = Object.keys(frequencyLabels)
  .filter(isRecurrenceFrequency)
  .map((frequency) => ({
    value: frequency,
    label: getRecurrenceFrequencyLabel(frequency),
  }));

export function* getRecurrenceDates(
  {
    firstScheduledDate,
    frequency,
  }: {
    firstScheduledDate: string;
    frequency: RecurrenceFrequency;
  },
  from: string,
): Generator<string> {
  if (!isLocalDateKey(firstScheduledDate) || !isLocalDateKey(from)) return;

  const anchor = toCalendarDate(firstScheduledDate);
  const firstIndex = getFirstIndex(anchor, toCalendarDate(from), frequency);
  for (let index = firstIndex; ; index++) {
    const date = getScheduledDate(anchor, index, frequency);
    if (!date) return;
    if (date >= from) yield date;
  }
}

const weeklyInterval = 7 * 24 * 60 * 60 * 1000;

function toCalendarDate(date: string) {
  // The keys already represent local calendar days. UTC keeps the arithmetic independent of DST.
  return new Date(`${date}T00:00:00Z`);
}

function getFirstIndex(
  anchor: Date,
  from: Date,
  frequency: RecurrenceFrequency,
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
  frequency: RecurrenceFrequency,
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
