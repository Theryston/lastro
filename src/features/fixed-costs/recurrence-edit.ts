import type { RecurrenceFrequency } from "../../shared/finance/recurrence-calendar";
import {
  getCalendarDateKey,
  getCalendarDay,
  getCurrentSchedule,
  getRecurrenceCycle,
  getRecurrenceStart,
  getScheduledOccurrences,
  getScheduleTermsOn,
  type ChargeChange,
  type ChargeTerms,
  type OccurrenceOverride,
  type RecurrenceEditJob,
  type RecurrenceSchedule,
  type ScheduledOccurrence,
  type ScheduleVersion,
} from "../../shared/finance/recurrence-schedule";

export type RecurrenceEditScope = "all" | "current" | "past" | "future";
export type RecurrenceRule =
  | { frequency: "weekly"; weekday: number }
  | { frequency: "monthly"; day: number }
  | { frequency: "annual"; month: number; day: number };

export type RecurrenceEdit = Pick<
  ChargeTerms,
  "description" | "amountInCents"
> & { rule: RecurrenceRule; editedFields?: (keyof ChargeChange)[] };
export type RecurrenceOutcome = ScheduledOccurrence & {
  id: string;
  status: "posted" | "skipped" | "removed";
};

export function getRecurrenceRule(
  frequency: RecurrenceFrequency,
  anchor: string,
): RecurrenceRule {
  const date = getCalendarDay(anchor);
  if (frequency === "weekly") return { frequency, weekday: date.getUTCDay() };
  if (frequency === "monthly") return { frequency, day: date.getUTCDate() };
  return { frequency, month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function anchorForRule(rule: RecurrenceRule) {
  if (rule.frequency === "weekly") {
    // 1 January 1 is a Monday in the proleptic Gregorian calendar.
    return `0001-01-0${((rule.weekday + 6) % 7) + 1}`;
  }
  const month = rule.frequency === "annual" ? rule.month : 1;
  const year = month === 2 && rule.day === 29 ? "0004" : "0001";
  return `${year}-${String(month).padStart(2, "0")}-${String(rule.day).padStart(2, "0")}`;
}

function dateInCycle(
  rule: RecurrenceRule,
  period: { from: string; through: string },
) {
  if (rule.frequency === "weekly") {
    const date = getCalendarDay(period.from);
    date.setUTCDate(date.getUTCDate() + ((rule.weekday + 6) % 7));
    return getCalendarDateKey(date);
  }
  const date = getCalendarDay(period.from);
  const month =
    rule.frequency === "annual" ? rule.month : date.getUTCMonth() + 1;
  date.setUTCMonth(month, 0);
  date.setUTCDate(Math.min(rule.day, date.getUTCDate()));
  return getCalendarDateKey(date);
}

export function getOpenOccurrences(
  recurrence: RecurrenceSchedule,
  outcomes: ReadonlySet<string>,
  from: string,
  through: string,
) {
  const result: ScheduledOccurrence[] = [];
  for (const charge of getScheduledOccurrences(recurrence, from)) {
    if (
      charge.date > through ||
      (recurrence.endedOn && charge.date > recurrence.endedOn)
    )
      break;
    if (!outcomes.has(charge.date)) result.push(charge);
  }
  return result;
}

export function getRecurrenceEditCandidates(
  recurrence: RecurrenceSchedule,
  outcomes: readonly RecurrenceOutcome[],
  today: string,
) {
  if (recurrence.endedOn) return [];
  const cycle = getRecurrenceCycle(
    today,
    getCurrentSchedule(recurrence).frequency,
  );
  const outcomeDates = new Set(outcomes.map(({ date }) => date));
  return [
    ...outcomes.filter(
      ({ date, status }) =>
        status === "posted" && date >= cycle.from && date <= cycle.through,
    ),
    ...getOpenOccurrences(recurrence, outcomeDates, cycle.from, cycle.through),
  ].sort((first, second) => first.date.localeCompare(second.date));
}

type AffectedCharge = { date: string; newDate?: string; amountInCents: number };
export type RecurrenceEditPreview = {
  job: RecurrenceEditJob;
  posted: AffectedCharge[];
  overdue: AffectedCharge[];
  future: AffectedCharge[];
  replaced: AffectedCharge[];
  continues: boolean;
};

function withOverride(
  overrides: OccurrenceOverride[],
  occurrence: OccurrenceOverride,
) {
  const previous =
    overrides.find(({ date }) => date === occurrence.replaces) ??
    overrides.find(({ date }) => date === occurrence.date);
  for (let index = overrides.length - 1; index >= 0; index--) {
    if (
      overrides[index].date === occurrence.date ||
      overrides[index] === previous
    ) {
      overrides.splice(index, 1);
    }
  }
  overrides.push({
    ...occurrence,
    replaces: previous?.replaces ?? occurrence.replaces,
  });
}

function nextOccurrences(
  recurrence: RecurrenceSchedule,
  outcomes: ReadonlySet<string>,
  today: string,
) {
  const items: AffectedCharge[] = [];
  for (const charge of getScheduledOccurrences(recurrence, today)) {
    if (recurrence.endedOn && charge.date > recurrence.endedOn) break;
    if (outcomes.has(charge.date)) continue;
    items.push({ date: charge.date, amountInCents: charge.amountInCents });
    if (items.length === 3) break;
  }
  return items;
}

export function previewRecurrenceEdit(
  recurrence: RecurrenceSchedule,
  outcomes: readonly RecurrenceOutcome[],
  today: string,
  edit: RecurrenceEdit,
  scope: RecurrenceEditScope,
  currentDate?: string,
): RecurrenceEditPreview | undefined {
  if (recurrence.endedOn && scope !== "past") return;
  const current = getCurrentSchedule(recurrence);
  const changes: ChargeChange = {};
  if (
    edit.editedFields?.includes("description") ??
    edit.description !== current.description
  )
    changes.description = edit.description;
  if (
    edit.editedFields?.includes("amountInCents") ??
    edit.amountInCents !== current.amountInCents
  )
    changes.amountInCents = edit.amountInCents;
  const hasChanges = Object.keys(changes).length > 0;
  const previousRule = getRecurrenceRule(current.frequency, current.anchor);
  const calendarChanged =
    JSON.stringify(previousRule) !== JSON.stringify(edit.rule);
  const futureScope = scope === "future" || scope === "all";
  const outcomeDates = new Set(outcomes.map(({ date }) => date));
  const outcomesByDate = new Map(
    outcomes.map((outcome) => [outcome.date, outcome]),
  );
  const preview: RecurrenceEditPreview = {
    job: { corrections: [] },
    posted: [],
    overdue: [],
    future: [],
    replaced: [],
    continues: false,
  };
  const overrides = [...(recurrence.occurrenceOverrides ?? [])];
  const posted = outcomes
    .filter(
      ({ status, date }) =>
        status === "posted" &&
        (scope === "all" ||
          scope === "past" ||
          (scope === "current" && date === currentDate)),
    )
    .sort((first, second) => second.date.localeCompare(first.date));
  if (hasChanges) {
    for (const charge of posted) {
      const next = { ...charge, ...changes };
      if (
        next.description === charge.description &&
        next.amountInCents === charge.amountInCents
      )
        continue;
      preview.job.corrections.push({ id: charge.id, changes });
      preview.posted.push({
        date: charge.date,
        amountInCents: next.amountInCents,
      });
    }
  }

  if (scope === "current") {
    const candidates = getRecurrenceEditCandidates(recurrence, outcomes, today);
    const candidate = candidates.find(({ date }) => date === currentDate);
    if (!candidate) return;
    if (!outcomeDates.has(candidate.date)) {
      const cycle = getRecurrenceCycle(today, current.frequency);
      const mayMove =
        calendarChanged && edit.rule.frequency === current.frequency;
      const newDate = mayMove ? dateInCycle(edit.rule, cycle) : candidate.date;
      if (
        newDate !== candidate.date &&
        (outcomeDates.has(newDate) ||
          candidates.some(({ date }) => date === newDate))
      )
        return;
      if (
        (changes.description !== undefined &&
          changes.description !== candidate.description) ||
        (changes.amountInCents !== undefined &&
          changes.amountInCents !== candidate.amountInCents) ||
        newDate !== candidate.date
      ) {
        const updated = {
          ...candidate,
          ...changes,
          date: newDate,
          replaces: newDate !== candidate.date ? candidate.date : undefined,
        };
        withOverride(overrides, updated);
        preview.job.occurrenceOverrides = overrides;
        preview.future.push({
          date: candidate.date,
          newDate,
          amountInCents: updated.amountInCents,
        });
      }
    }
  }

  if (futureScope && (hasChanges || calendarChanged)) {
    const overdue = getOpenOccurrences(
      recurrence,
      outcomeDates,
      getRecurrenceStart(recurrence),
      today,
    ).filter(({ date }) => date < today);
    if (scope === "all" && hasChanges) {
      for (const charge of overdue) {
        const updated = { ...charge, ...changes };
        if (
          updated.description === charge.description &&
          updated.amountInCents === charge.amountInCents
        )
          continue;
        withOverride(overrides, updated);
        preview.overdue.push({
          date: charge.date,
          amountInCents: updated.amountInCents,
        });
      }
    }

    let nextOverrides = overrides;
    if (calendarChanged) {
      preview.replaced = nextOccurrences(recurrence, outcomeDates, today);
      // Preserve confirmed, skipped and removed outcomes that were scheduled ahead of the cutover.
      nextOverrides = overrides.flatMap((charge) => {
        if (charge.date < today || outcomeDates.has(charge.date))
          return [charge];
        return charge.replaces && charge.replaces < today
          ? [
              {
                ...charge,
                date: charge.replaces,
                replaces: undefined,
                suppressed: true,
              },
            ]
          : [];
      });
      for (const event of outcomes) {
        if (event.date < today) continue;
        withOverride(nextOverrides, {
          ...getScheduleTermsOn(recurrence, event.date),
          date: event.date,
        });
      }
    } else {
      nextOverrides = overrides.map((charge) =>
        charge.date >= today && !outcomesByDate.has(charge.date)
          ? { ...charge, ...changes }
          : charge,
      );
    }

    const from =
      today > recurrence.firstScheduledDate
        ? today
        : recurrence.firstScheduledDate;
    const description = changes.description ?? current.description;
    const amountInCents = changes.amountInCents ?? current.amountInCents;
    const changesFutureTerms =
      description !== current.description ||
      amountInCents !== current.amountInCents ||
      nextOverrides.some(
        (charge, index) =>
          charge.description !== overrides[index]?.description ||
          charge.amountInCents !== overrides[index]?.amountInCents,
      );
    if (!calendarChanged && !changesFutureTerms) {
      if (preview.overdue.length) preview.job.occurrenceOverrides = overrides;
      return preview.posted.length || preview.overdue.length
        ? preview
        : undefined;
    }
    const version: ScheduleVersion = {
      from,
      description,
      amountInCents,
      frequency: edit.rule.frequency,
      anchor: calendarChanged ? anchorForRule(edit.rule) : current.anchor,
      occupiedCycles: calendarChanged
        ? [
            ...new Set(
              [...outcomes, ...overdue].map(
                ({ date }) =>
                  getRecurrenceCycle(date, edit.rule.frequency).from,
              ),
            ),
          ].sort()
        : current.occupiedCycles,
    };
    preview.job.scheduleVersions = [
      ...(recurrence.scheduleVersions ?? []).filter(
        ({ from: starts }) => starts < from,
      ),
      version,
    ];
    preview.job.occurrenceOverrides = nextOverrides;
    preview.future = nextOccurrences(
      {
        ...recurrence,
        scheduleVersions: preview.job.scheduleVersions,
        occurrenceOverrides: nextOverrides,
      },
      outcomeDates,
      today,
    );
    preview.continues = preview.future.length > 0;
  }

  if (
    !preview.job.corrections.length &&
    !preview.job.scheduleVersions &&
    !preview.job.occurrenceOverrides
  )
    return;
  return preview;
}
