import { getLocalCalendarMonth } from "./local-date";
import {
  getRecurrenceDates,
  type RecurrenceFrequency,
} from "./recurrence-calendar";
import type { RecurrenceTerms } from "./recurrence-terms";

export type ChargeTerms = Pick<
  RecurrenceTerms,
  "description" | "amountInCents" | "frequency"
>;
export type ChargeChange = Partial<
  Pick<ChargeTerms, "description" | "amountInCents">
>;

export type ScheduleVersion = ChargeTerms & {
  from: string;
  anchor: string;
  occupiedCycles?: string[];
};

export type ScheduledOccurrence = ChargeTerms & { date: string };
export type OccurrenceOverride = ScheduledOccurrence & {
  replaces?: string;
  suppressed?: boolean;
};

export type RecurrenceSchedule = ChargeTerms & {
  id: string;
  firstScheduledDate: string;
  endedOn?: string;
  scheduleVersions?: ScheduleVersion[];
  occurrenceOverrides?: OccurrenceOverride[];
  pendingEdit?: RecurrenceEditJob;
};

export type RecurrenceEditJob = {
  corrections: { id: string; changes: ChargeChange }[];
  scheduleVersions?: ScheduleVersion[];
  occurrenceOverrides?: OccurrenceOverride[];
};

function originalVersion(recurrence: RecurrenceSchedule): ScheduleVersion {
  return {
    from: recurrence.firstScheduledDate,
    anchor: recurrence.firstScheduledDate,
    description: recurrence.description,
    amountInCents: recurrence.amountInCents,
    frequency: recurrence.frequency,
  };
}

export function getCurrentSchedule(recurrence: RecurrenceSchedule) {
  return recurrence.scheduleVersions?.at(-1) ?? originalVersion(recurrence);
}

export function getScheduleTermsOn(
  recurrence: RecurrenceSchedule,
  date: string,
): ChargeTerms {
  const terms =
    recurrence.occurrenceOverrides?.find((charge) => charge.date === date) ??
    recurrence.scheduleVersions?.findLast((version) => version.from <= date) ??
    originalVersion(recurrence);
  const { description, amountInCents, frequency } = terms;
  return { description, amountInCents, frequency };
}

export function getRecurrenceStart(recurrence: RecurrenceSchedule) {
  return (recurrence.occurrenceOverrides ?? []).reduce(
    (first, charge) =>
      !charge.suppressed && charge.date < first ? charge.date : first,
    recurrence.firstScheduledDate,
  );
}

export function getCalendarDay(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

export function getCalendarDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function getRecurrenceCycle(
  date: string,
  frequency: RecurrenceFrequency,
) {
  if (frequency === "annual") {
    const year = date.slice(0, 4);
    return { from: `${year}-01-01`, through: `${year}-12-31` };
  }
  if (frequency === "monthly") {
    const month = getLocalCalendarMonth(new Date(), date.slice(0, 7));
    return { from: month.firstDate, through: month.lastDate };
  }
  const monday = getCalendarDay(date);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return {
    from:
      monday.getUTCFullYear() < 1 ? "0001-01-01" : getCalendarDateKey(monday),
    through:
      sunday.getUTCFullYear() > 9999
        ? "9999-12-31"
        : getCalendarDateKey(sunday),
  };
}

function* regularOccurrences(recurrence: RecurrenceSchedule, from: string) {
  const versions = [
    originalVersion(recurrence),
    ...(recurrence.scheduleVersions ?? []),
  ];
  const excluded = new Set(
    recurrence.occurrenceOverrides?.flatMap(({ date, replaces }) =>
      replaces ? [date, replaces] : [date],
    ),
  );
  for (const [index, version] of versions.entries()) {
    const next = versions[index + 1];
    const start = from > version.from ? from : version.from;
    if (next && start >= next.from) continue;
    const occupied = new Set(version.occupiedCycles);
    for (const date of getRecurrenceDates(
      { firstScheduledDate: version.anchor, frequency: version.frequency },
      start,
    )) {
      if (next && date >= next.from) break;
      if (excluded.has(date)) continue;
      if (
        occupied.size &&
        occupied.has(getRecurrenceCycle(date, version.frequency).from)
      )
        continue;
      yield {
        date,
        description: version.description,
        amountInCents: version.amountInCents,
        frequency: version.frequency,
      };
    }
  }
}

export function* getScheduledOccurrences(
  recurrence: RecurrenceSchedule,
  from: string,
) {
  const overrides = (recurrence.occurrenceOverrides ?? [])
    .filter(({ date, suppressed }) => !suppressed && date >= from)
    .sort((first, second) => first.date.localeCompare(second.date));
  let index = 0;
  for (const occurrence of regularOccurrences(recurrence, from)) {
    while (
      index < overrides.length &&
      overrides[index].date < occurrence.date
    ) {
      yield overrides[index++];
    }
    yield occurrence;
  }
  yield* overrides.slice(index);
}
