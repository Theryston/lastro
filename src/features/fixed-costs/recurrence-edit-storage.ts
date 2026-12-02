import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  getScheduleTermsOn,
  type ChargeChange,
  type RecurrenceEditJob,
  type RecurrenceSchedule,
} from "../../shared/finance/recurrence-schedule";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  getBankRecurrenceCollection,
  type BankRecurrenceCollection,
} from "../bank-recurrences/bank-recurrence-collection";
import {
  getBankRecurrenceSkipCollection,
  type BankRecurrenceSkipCollection,
} from "../bank-recurrences/bank-recurrence-skip-collection";
import type { BankRecurrenceSkip } from "../bank-recurrences/bank-recurrence";
import {
  getBankTransactionCollection,
  type BankTransactionCollection,
} from "../bank-transactions/bank-transaction-collection";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import { runCategoryRecurrenceCommand } from "../categories/category-collection";
import {
  getCreditCardRecurrenceStorage,
  type CreditCardRecurrenceStorage,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { postDueCreditCardRecurrenceCharges } from "../credit-card-recurrences/credit-card-recurrence-posting";
import type { CreditCardPurchaseRecord } from "../credit-cards/credit-card-purchase";
import {
  previewRecurrenceEdit,
  type RecurrenceEdit,
  type RecurrenceEditPreview,
  type RecurrenceEditScope,
  type RecurrenceOutcome,
} from "./recurrence-edit";

export function getBankRecurrenceOutcomes(
  recurrence: RecurrenceSchedule,
  transactions: readonly BankTransaction[],
  skips: readonly BankRecurrenceSkip[],
): RecurrenceOutcome[] {
  return [
    ...transactions.flatMap((row): RecurrenceOutcome[] => {
      const link = row.recurrenceCharge;
      if (link?.recurrenceId !== recurrence.id) return [];
      return [
        {
          ...getScheduleTermsOn(recurrence, link.scheduledDate),
          id: row.id,
          date: link.scheduledDate,
          status: "posted",
          description: row.description,
          amountInCents: row.amountInCents,
        },
      ];
    }),
    ...skips.flatMap(
      ({ id, recurrenceId, scheduledDate }): RecurrenceOutcome[] =>
        recurrenceId === recurrence.id
          ? [
              {
                ...getScheduleTermsOn(recurrence, scheduledDate),
                id,
                date: scheduledDate,
                status: "skipped",
              },
            ]
          : [],
    ),
  ];
}

export function getCreditCardRecurrenceOutcomes(
  recurrence: RecurrenceSchedule,
  records: readonly CreditCardPurchaseRecord[],
): RecurrenceOutcome[] {
  return records.flatMap((record): RecurrenceOutcome[] => {
    const link = record.recurrenceCharge;
    if (link?.recurrenceId !== recurrence.id) return [];
    return [
      {
        ...getScheduleTermsOn(recurrence, link.scheduledDate),
        id: record.id,
        date: link.scheduledDate,
        status: record.recurrenceOutcome ?? "posted",
        description: record.description,
        amountInCents: record.amountInCents,
      },
    ];
  });
}

type EditRequest =
  | {
      id: string;
      edit: RecurrenceEdit;
      scope: RecurrenceEditScope;
      currentDate?: string;
      preview: RecurrenceEditPreview;
    }
  | { id: string };

type EditStorage = {
  get: (id: string) => RecurrenceSchedule | undefined;
  outcomes: (recurrence: RecurrenceSchedule) => RecurrenceOutcome[];
  write: (
    id: string,
    update: (draft: RecurrenceSchedule) => void,
  ) => Promise<unknown>;
  correct: (corrections: Map<string, ChargeChange>) => Promise<void>;
};

async function finishEdit(
  storage: EditStorage,
  id: string,
  job: RecurrenceEditJob,
) {
  if (job.corrections.length) {
    await storage.correct(
      new Map(job.corrections.map(({ id, changes }) => [id, changes])),
    );
  }
  await storage.write(id, (draft) => {
    if (job.scheduleVersions) draft.scheduleVersions = job.scheduleVersions;
    if (job.occurrenceOverrides)
      draft.occurrenceOverrides = job.occurrenceOverrides;
    delete draft.pendingEdit;
  });
}

async function applyEdit(
  storage: EditStorage,
  request: EditRequest,
  today: string,
) {
  const recurrence = storage.get(request.id);
  if (!recurrence) throw new Error("This recurrence could not be found.");
  if (recurrence.pendingEdit) {
    await finishEdit(storage, recurrence.id, recurrence.pendingEdit);
    return getEditResult(recurrence.pendingEdit);
  }
  if (!("edit" in request)) return "changed" as const;

  const preview = previewRecurrenceEdit(
    recurrence,
    storage.outcomes(recurrence),
    today,
    request.edit,
    request.scope,
    request.currentDate,
  );
  if (!preview || JSON.stringify(preview) !== JSON.stringify(request.preview))
    return "changed" as const;

  // Keep the correction and the schedule together across a process restart.
  await storage.write(recurrence.id, (draft) => {
    draft.pendingEdit = preview.job;
  });
  await finishEdit(storage, recurrence.id, preview.job);
  return getEditResult(preview.job);
}

function getEditResult(job: RecurrenceEditJob) {
  return job.scheduleVersions || job.occurrenceOverrides
    ? "scheduled"
    : "saved";
}

type BankEditCollections = {
  recurrences: BankRecurrenceCollection;
  transactions: BankTransactionCollection;
  skips: BankRecurrenceSkipCollection;
};

async function getBankEditCollections(): Promise<BankEditCollections> {
  const [recurrences, transactions, skips] = await Promise.all([
    getBankRecurrenceCollection(),
    getBankTransactionCollection(),
    getBankRecurrenceSkipCollection(),
  ]);
  return { recurrences, transactions, skips };
}

function withBankEditStorage<Result>(
  { recurrences, transactions, skips }: BankEditCollections,
  operation: (
    storage: EditStorage,
    recurrences: readonly RecurrenceSchedule[],
  ) => Promise<Result>,
) {
  return runCategoryRecurrenceCommand(recurrences, () =>
    runCollectionCommand(transactions, async () => {
      await skips.preload();
      return operation(
        {
          get: (id) => recurrences.get(id),
          outcomes: (recurrence) =>
            getBankRecurrenceOutcomes(
              recurrence,
              transactions.toArray,
              skips.toArray,
            ),
          write: (id, update) =>
            recurrences
              .update(id, { optimistic: false }, update)
              .when("settled"),
          async correct(changes) {
            const ids = [...changes.keys()].filter((id) =>
              transactions.has(id),
            );
            if (ids.length)
              await transactions
                .update(ids, { optimistic: false }, (drafts) => {
                  for (const draft of drafts)
                    Object.assign(draft, changes.get(draft.id));
                })
                .when("settled");
          },
        },
        recurrences.toArray,
      );
    }),
  );
}

type CardEditCollections = Pick<
  CreditCardRecurrenceStorage,
  "recurrences" | "purchases"
>;

function withCardEditStorage<Result>(
  { recurrences, purchases }: CardEditCollections,
  operation: (
    storage: EditStorage,
    recurrences: readonly RecurrenceSchedule[],
  ) => Promise<Result>,
  afterEdit?: { today: string; id: string },
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    const result = await runCollectionCommand(purchases, () =>
      operation(
        {
          get: (id) => recurrences.get(id),
          outcomes: (recurrence) =>
            getCreditCardRecurrenceOutcomes(recurrence, purchases.toArray),
          write: (id, update) =>
            recurrences
              .update(id, { optimistic: false }, update)
              .when("settled"),
          async correct(changes) {
            const ids = [...changes.keys()].filter((id) => purchases.has(id));
            if (ids.length)
              await purchases
                .update(ids, { optimistic: false }, (drafts) => {
                  for (const draft of drafts)
                    Object.assign(draft, changes.get(draft.id));
                })
                .when("settled");
          },
        },
        recurrences.toArray,
      ),
    );
    const edited = afterEdit && recurrences.get(afterEdit.id);
    if (afterEdit && edited && result === "scheduled") {
      await postDueCreditCardRecurrenceCharges(
        purchases,
        [edited],
        afterEdit.today,
      ).catch((error: unknown) => {
        console.error(
          "Lastro will retry posting the updated card charges.",
          error,
        );
      });
    }
    return result;
  });
}

export async function applyBankRecurrenceEdit(
  collections: BankEditCollections,
  request: EditRequest,
  today: string,
) {
  const result = await withBankEditStorage(collections, (storage) =>
    applyEdit(storage, request, today),
  );
  return result === "scheduled" ? "saved" : result;
}

export async function applyCardRecurrenceEdit(
  collections: CardEditCollections,
  request: EditRequest,
  today: string,
) {
  const result = await withCardEditStorage(
    collections,
    (storage) => applyEdit(storage, request, today),
    { today, id: request.id },
  );
  return result === "scheduled" ? "saved" : result;
}

export async function saveRecurrenceEdit(
  kind: "bank" | "card",
  request: EditRequest,
) {
  const today = getLocalDateKey();
  return kind === "bank"
    ? applyBankRecurrenceEdit(await getBankEditCollections(), request, today)
    : applyCardRecurrenceEdit(
        await getCreditCardRecurrenceStorage(),
        request,
        today,
      );
}

export async function recoverPendingRecurrenceEdits() {
  async function recover(
    storage: EditStorage,
    recurrences: readonly RecurrenceSchedule[],
  ) {
    for (const { id, pendingEdit } of recurrences) {
      if (pendingEdit) await finishEdit(storage, id, pendingEdit);
    }
  }
  await withBankEditStorage(await getBankEditCollections(), recover);
  await withCardEditStorage(await getCreditCardRecurrenceStorage(), recover);
}
