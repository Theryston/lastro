import { isLocalDateKey } from "../../shared/finance/local-date";
import {
  getRecurrenceStart,
  getScheduledOccurrences,
  getScheduleTermsOn,
  type RecurrenceSchedule,
} from "../../shared/finance/recurrence-schedule";
import type { RecurrenceTerms } from "../../shared/finance/recurrence-terms";
import type { CategoryId } from "../categories/category";
import {
  getCreditCardRecurrencePurchaseId,
  type CreditCardPurchaseRecord,
  type CreditCardRecurrenceChargeLink,
} from "../credit-cards/credit-card-purchase";

export type CreditCardRecurrenceInput = RecurrenceTerms & {
  cardId: string;
};

export type CreditCardRecurrence = CreditCardRecurrenceInput &
  RecurrenceSchedule & {
    categoryHistory?: { through: string; category?: CategoryId }[];
  };

export type CreditCardRecurrenceCharge = Omit<
  CreditCardRecurrenceInput,
  "firstScheduledDate"
> &
  CreditCardRecurrenceChargeLink &
  (
    | { status: "expected" }
    | { status: "skipped" | "removed" | "cancelled" }
    | { status: "posted"; purchaseId: string }
  );

export const creditCardRecurrenceStatusLabels = {
  expected: "Expected",
  posted: "Posted",
  skipped: "Skipped",
  removed: "Removed",
  cancelled: "Cancelled",
} as const;

export type CreditCardRecurrenceChargeAction = "skip" | "remove" | "restore";

export function getCreditCardRecurrenceChargeAction(
  recurrence: CreditCardRecurrence,
  charge: CreditCardRecurrenceCharge,
  today: string,
): CreditCardRecurrenceChargeAction | undefined {
  if (charge.status === "posted") return "remove";
  if (recurrence.endedOn && charge.scheduledDate > recurrence.endedOn) return;
  if (charge.status === "skipped" || charge.status === "removed")
    return "restore";
  if (charge.status === "expected" && charge.scheduledDate > today)
    return "skip";
}

export function getCreditCardRecurrencePurchase(
  charge: CreditCardRecurrenceCharge,
) {
  const {
    recurrenceId,
    scheduledDate,
    cardId,
    description,
    category,
    amountInCents,
  } = charge;
  const recurrenceCharge = { recurrenceId, scheduledDate };
  return {
    id: getCreditCardRecurrencePurchaseId(recurrenceCharge),
    recurrenceCharge,
    purchaseDate: scheduledDate,
    cardId,
    description,
    category,
    amountInCents,
  };
}

type ChargeRange = {
  from: string;
  through: string;
  records?: readonly CreditCardPurchaseRecord[];
};

export function getCreditCardRecurrenceCharges(
  recurrences: readonly CreditCardRecurrence[],
  { from, through, records = [] }: ChargeRange,
) {
  if (!isLocalDateKey(through) || from > through) return [];

  const recordsById = indexRecurrenceRecords(records);
  const charges: CreditCardRecurrenceCharge[] = [];
  for (const recurrence of recurrences) {
    for (const { date } of getScheduledOccurrences(recurrence, from)) {
      if (date > through) break;
      charges.push(getCharge(recurrence, date, recordsById));
    }
  }

  return charges.sort(
    (first, second) =>
      first.scheduledDate.localeCompare(second.scheduledDate) ||
      first.recurrenceId.localeCompare(second.recurrenceId),
  );
}

export function getCreditCardRecurrenceCharge(
  recurrence: CreditCardRecurrence,
  scheduledDate: string,
  records?: readonly CreditCardPurchaseRecord[],
) {
  return getCreditCardRecurrenceCharges([recurrence], {
    from: scheduledDate,
    through: scheduledDate,
    records,
  })[0];
}

export function* getDueCreditCardRecurrenceCharges(
  recurrences: readonly CreditCardRecurrence[],
  today: string,
  records: readonly CreditCardPurchaseRecord[],
) {
  if (!isLocalDateKey(today)) return;

  const recordsById = indexRecurrenceRecords(records);
  for (const recurrence of recurrences) {
    if (recurrence.pendingEdit) continue;
    for (const { date } of getScheduledOccurrences(
      recurrence,
      getRecurrenceStart(recurrence),
    )) {
      if (
        date > today ||
        (recurrence.endedOn !== undefined && date > recurrence.endedOn)
      ) {
        break;
      }
      const charge = getCharge(recurrence, date, recordsById);
      if (charge.status === "expected") yield charge;
    }
  }
}

export function getNextCreditCardRecurrenceCharge(
  recurrence: CreditCardRecurrence,
  from: string,
  records: readonly CreditCardPurchaseRecord[] = [],
) {
  const recordsById = indexRecurrenceRecords(records);
  for (const { date } of getScheduledOccurrences(recurrence, from)) {
    if (recurrence.endedOn !== undefined && date > recurrence.endedOn) break;

    const charge = getCharge(recurrence, date, recordsById);
    if (charge.status === "expected") return charge;
  }
}

export function getCreditCardRecurrenceHistory(
  recurrence: CreditCardRecurrence,
  records: readonly CreditCardPurchaseRecord[],
) {
  const recordsById = indexRecurrenceRecords(records);
  const dates = records.flatMap(({ recurrenceCharge }) =>
    recurrenceCharge?.recurrenceId === recurrence.id
      ? [recurrenceCharge.scheduledDate]
      : [],
  );
  return dates
    .sort((first, second) => second.localeCompare(first))
    .map((date) => getCharge(recurrence, date, recordsById));
}

export function getCreditCardRecurrenceDetail(
  recurrence: CreditCardRecurrence,
  today: string,
  records: readonly CreditCardPurchaseRecord[],
  scheduledDate?: string,
) {
  const nextCharge = getNextCreditCardRecurrenceCharge(
    recurrence,
    today,
    records,
  );
  const history = getCreditCardRecurrenceHistory(recurrence, records);
  const selectedCharge = scheduledDate
    ? getCreditCardRecurrenceCharge(recurrence, scheduledDate, records)
    : undefined;
  return {
    nextCharge,
    history,
    statementCharge: selectedCharge ?? nextCharge ?? history[0],
  };
}

function indexRecurrenceRecords(records: readonly CreditCardPurchaseRecord[]) {
  return new Map(
    records
      .filter((record) => record.recurrenceCharge)
      .map((record) => [record.id, record]),
  );
}

export function getScheduledCreditCardRecurrenceCategory(
  recurrence: CreditCardRecurrence,
  scheduledDate: string,
) {
  const history = recurrence.categoryHistory?.find(
    ({ through }) => scheduledDate <= through,
  );
  return history ? history.category : recurrence.category;
}

function getCharge(
  recurrence: CreditCardRecurrence,
  scheduledDate: string,
  records: ReadonlyMap<string, CreditCardPurchaseRecord>,
): CreditCardRecurrenceCharge {
  const link = { recurrenceId: recurrence.id, scheduledDate };
  const record = records.get(getCreditCardRecurrencePurchaseId(link));
  const charge = {
    ...link,
    cardId: recurrence.cardId,
    ...getScheduleTermsOn(recurrence, scheduledDate),
    category: record?.recurrenceCharge
      ? record.category
      : getScheduledCreditCardRecurrenceCategory(recurrence, scheduledDate),
  };
  if (record?.recurrenceOutcome) {
    return {
      ...charge,
      description: record.description,
      amountInCents: record.amountInCents,
      status: record.recurrenceOutcome,
    };
  }
  if (record)
    return {
      ...charge,
      description: record.description,
      amountInCents: record.amountInCents,
      status: "posted",
      purchaseId: record.id,
    };
  if (recurrence.endedOn !== undefined && scheduledDate > recurrence.endedOn) {
    return { ...charge, status: "cancelled" };
  }
  return { ...charge, status: "expected" };
}
