import { getScheduledOccurrences } from "../../shared/finance/recurrence-schedule";
import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { createBankRecurrenceCollection } from "../bank-recurrences/bank-recurrence-collection";
import { createBankRecurrenceSkipCollection } from "../bank-recurrences/bank-recurrence-skip-collection";
import {
  getBankRecurrenceCharge,
  getBankRecurrenceDebitId,
} from "../bank-recurrences/bank-recurrence";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { createCreditCardRecurrenceCollection } from "../credit-card-recurrences/credit-card-recurrence-collection";
import { getCreditCardRecurrencePurchaseId } from "../credit-cards/credit-card-purchase";
import { createCreditCardPurchaseCollection } from "../credit-cards/credit-card-purchase-collection";
import { getCreditCardStatement } from "../credit-cards/credit-card-statement";
import {
  previewRecurrenceEdit,
  type RecurrenceEdit,
  type RecurrenceOutcome,
} from "./recurrence-edit";
import {
  applyBankRecurrenceEdit,
  applyCardRecurrenceEdit,
  getBankRecurrenceOutcomes,
  getCreditCardRecurrenceOutcomes,
} from "./recurrence-edit-storage";

const fridaySchedule = {
  id: "subscription",
  description: "Subscription",
  amountInCents: 5_000,
  frequency: "weekly",
  firstScheduledDate: "2026-11-20",
} as const;

export function testRecurrenceEditScopes() {
  const today = "2026-12-02";
  const outcomes: RecurrenceOutcome[] = [
    { ...fridaySchedule, id: "paid", date: "2026-11-20", status: "posted" },
    { ...fridaySchedule, id: "skipped", date: "2026-12-11", status: "skipped" },
  ];
  const edit: RecurrenceEdit = {
    description: "New subscription",
    amountInCents: 7_000,
    rule: { frequency: "weekly", weekday: 2 },
  };
  const all = previewRecurrenceEdit(
    fridaySchedule,
    outcomes,
    today,
    edit,
    "all",
  );
  const future = previewRecurrenceEdit(
    fridaySchedule,
    outcomes,
    today,
    edit,
    "future",
  );
  const past = previewRecurrenceEdit(
    fridaySchedule,
    outcomes,
    today,
    edit,
    "past",
  );
  const current = previewRecurrenceEdit(
    fridaySchedule,
    outcomes,
    today,
    edit,
    "current",
    "2026-12-04",
  );
  if (
    all?.job.corrections[0]?.id !== "paid" ||
    all.overdue[0]?.date !== "2026-11-27" ||
    all.replaced[0]?.date !== "2026-12-04" ||
    all.future[0]?.date !== "2026-12-15" ||
    future?.job.corrections.length !== 0 ||
    future.overdue.length !== 0 ||
    past?.posted.length !== 1 ||
    past.job.scheduleVersions ||
    current?.future[0]?.newDate !== "2026-12-01" ||
    current.job.scheduleVersions
  )
    throw new Error(
      "Each edit scope must affect only its eligible charges and preserve skipped cycles.",
    );

  const resetPastAmount = previewRecurrenceEdit(
    fridaySchedule,
    [{ ...outcomes[0], amountInCents: 6_000 }],
    today,
    {
      ...fridaySchedule,
      editedFields: ["amountInCents"],
      rule: { frequency: "weekly", weekday: 5 },
    },
    "past",
  );
  if (resetPastAmount?.job.corrections[0]?.changes.amountInCents !== 5_000)
    throw new Error("A historical amount can be reset to the schedule amount.");

  const edited = {
    ...fridaySchedule,
    occurrenceOverrides: current.job.occurrenceOverrides,
  };
  const first = getScheduledOccurrences(edited, "2026-12-01").next().value;
  if (!first || first.date !== "2026-12-01" || first.amountInCents !== 7_000) {
    throw new Error(
      "A current-cycle date adjustment must replace its original planned charge.",
    );
  }

  const monthly = {
    ...fridaySchedule,
    frequency: "monthly" as const,
    firstScheduledDate: "2026-12-04",
  };
  const weekly = previewRecurrenceEdit(
    monthly,
    [{ ...monthly, id: "paid", date: "2026-12-04", status: "posted" }],
    "2026-12-07",
    edit,
    "future",
  );
  const pending = previewRecurrenceEdit(
    { ...fridaySchedule, firstScheduledDate: "2026-12-01" },
    [],
    today,
    { ...edit, rule: { frequency: "monthly", day: 15 } },
    "all",
  );
  if (
    weekly?.future[0]?.date !== "2026-12-08" ||
    pending?.future[0]?.date !== "2027-01-15" ||
    pending.overdue[0]?.date !== "2026-12-01"
  ) {
    throw new Error(
      "A cadence change must leave an occupied period alone and allow the next eligible period.",
    );
  }
}

type Persistence = Parameters<typeof createBankRecurrenceCollection>[0];

function createEditTestStorage(persistence: Persistence) {
  const bank = {
    recurrences: createBankRecurrenceCollection(persistence),
    transactions: createBankTransactionCollection(persistence),
    skips: createBankRecurrenceSkipCollection(persistence),
  };
  const card = {
    recurrences: createCreditCardRecurrenceCollection(persistence),
    purchases: createCreditCardPurchaseCollection(persistence),
  };
  const collections = [
    ...Object.values(bank),
    ...Object.values(card),
    bank.recurrences.utils.getCategories(),
  ];
  return {
    bank,
    card,
    async preload() {
      await Promise.all(collections.map((collection) => collection.preload()));
    },
    async cleanup() {
      await Promise.all(collections.map((collection) => collection.cleanup()));
    },
  };
}

export function testRecurrenceEditReopen() {
  const scheduledDate = "2026-12-01";
  const today = "2026-12-02";
  const schedule = { ...fridaySchedule, firstScheduledDate: scheduledDate };
  const link = { recurrenceId: schedule.id, scheduledDate };
  const bankId = getBankRecurrenceDebitId(link);
  const purchaseId = getCreditCardRecurrencePurchaseId(link);
  const edit: RecurrenceEdit = {
    description: "Corrected subscription",
    amountInCents: 7_000,
    rule: { frequency: "weekly", weekday: 2 },
  };
  const bankRecurrence = { ...schedule, accountId: "checking" };
  const cardRecurrence = { ...schedule, cardId: "card" };

  return testCollectionReopen(
    "lastro-edit-recurrences-test",
    createEditTestStorage,
    async ({ bank, card }) => {
      await bank.recurrences.insert(bankRecurrence).when("settled");
      await card.recurrences.insert(cardRecurrence).when("settled");
      await bank.transactions
        .insert({
          id: bankId,
          accountId: "checking",
          direction: "debit",
          amountInCents: 5_000,
          description: schedule.description,
          movementDate: today,
          registrationOrder: 1,
          recurrenceCharge: link,
        })
        .when("settled");
      await card.purchases
        .insert({
          id: purchaseId,
          cardId: "card",
          amountInCents: 5_000,
          description: schedule.description,
          purchaseDate: scheduledDate,
          recurrenceCharge: link,
        })
        .when("settled");
      const bankPreview = previewRecurrenceEdit(
        bankRecurrence,
        getBankRecurrenceOutcomes(
          bankRecurrence,
          bank.transactions.toArray,
          [],
        ),
        today,
        edit,
        "all",
      );
      const cardPreview = previewRecurrenceEdit(
        cardRecurrence,
        getCreditCardRecurrenceOutcomes(cardRecurrence, card.purchases.toArray),
        today,
        edit,
        "past",
      );
      if (!bankPreview || !cardPreview)
        throw new Error("Expected both edit previews to be available.");
      // Simulate an interruption after recording the intention but before applying any changes.
      await bank.recurrences
        .update(schedule.id, (draft) => {
          draft.pendingEdit = bankPreview.job;
        })
        .when("settled");
      if (
        (await applyCardRecurrenceEdit(
          card,
          { id: schedule.id, edit, scope: "past", preview: cardPreview },
          today,
        )) !== "saved"
      )
        throw new Error("Expected the card edit to save.");
    },
    async ({ bank }) => {
      if (
        (await applyBankRecurrenceEdit(bank, { id: schedule.id }, today)) !==
        "saved"
      )
        throw new Error("Expected the pending bank edit to recover.");
    },
    ({ bank, card }) => {
      const recurrence = bank.recurrences.get(schedule.id);
      const debit = bank.transactions.get(bankId);
      const purchase = card.purchases.get(purchaseId);
      if (
        !recurrence ||
        recurrence.pendingEdit ||
        debit?.amountInCents !== 7_000 ||
        debit.description !== edit.description ||
        debit.movementDate !== today ||
        purchase?.amountInCents !== 7_000 ||
        purchase.purchaseDate !== scheduledDate
      ) {
        throw new Error(
          "Reopening must recover the corrected records with their original dates.",
        );
      }
      const next = getBankRecurrenceCharge(
        recurrence,
        "2026-12-08",
        today,
        bank.transactions.toArray,
      );
      const statement = getCreditCardStatement(
        {
          id: "card",
          name: "Card",
          closingDay: 25,
          dueDay: 2,
          limitInCents: 20_000,
          registrationOrder: 1,
        },
        today,
        card.purchases.toArray,
        undefined,
        [],
        [
          {
            id: "payment",
            accountId: "other-account",
            direction: "debit",
            description: "Payment",
            amountInCents: 5_000,
            movementDate: today,
            registrationOrder: 1,
            statementPayment: { cardId: "card", statementMonth: "2026-12" },
          },
        ],
      );
      if (
        next?.amountInCents !== 7_000 ||
        statement.remainingBalanceInCents !== 2_000n ||
        statement.paymentHistory[0]?.amountInCents !== 5_000
      ) {
        throw new Error(
          "The updated schedule and statement must recover without changing the recorded payment.",
        );
      }
    },
  );
}
