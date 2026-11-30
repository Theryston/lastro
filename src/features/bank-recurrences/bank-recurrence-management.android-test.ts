import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getBankStatement } from "../bank-accounts/bank-statement";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import {
  getBankRecurrenceCharge,
  getBankRecurrenceHistory,
  getNextBankRecurrenceCharge,
} from "./bank-recurrence";
import {
  changeBankRecurrenceCategory,
  createBankRecurrenceCollection,
  endBankRecurrence,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import {
  confirmBankRecurrenceCharge,
  undoBankRecurrenceConfirmation,
} from "./bank-recurrence-confirmation";
import {
  createBankRecurrenceSkipCollection,
  reopenBankRecurrenceCharge,
  skipBankRecurrenceCharge,
} from "./bank-recurrence-skip-collection";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";

const recurrenceId = "pool-membership";
const today = "2026-11-08";
const account = {
  id: "checking-account",
  name: "Checking",
  type: "checking",
  registrationOrder: 1,
} as const;
const terms = {
  accountId: account.id,
  description: "Pool membership",
  category: "physical-activity",
  amountInCents: 7_500,
  frequency: "weekly",
  firstScheduledDate: "2026-10-25",
} as const;
type Persistence = Parameters<typeof createBankRecurrenceCollection>[0];

function createRecurrenceCollections(persistence: Persistence) {
  const recurrences = createBankRecurrenceCollection(persistence);
  const transactions = createBankTransactionCollection(persistence);
  const skips = createBankRecurrenceSkipCollection(persistence);
  return {
    recurrences,
    transactions,
    skips,
    async preload() {
      await Promise.all([
        recurrences.preload(),
        transactions.preload(),
        skips.preload(),
      ]);
    },
    async cleanup() {
      await Promise.all([
        recurrences.cleanup(),
        transactions.cleanup(),
        skips.cleanup(),
      ]);
    },
  };
}

export function testBankRecurrenceArchiveReopen() {
  const skipped = { recurrenceId, scheduledDate: today };

  return testCollectionReopen(
    "lastro-bank-recurrence-archive-test",
    createRecurrenceCollections,
    async ({ recurrences, transactions, skips }) => {
      await registerBankRecurrence(
        recurrences,
        recurrenceId,
        { ...terms, firstScheduledDate: today },
        today,
      );
      await skipBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        skipped,
        today,
      );
      await endBankRecurrence(recurrences, recurrenceId, today);
    },
    ({ recurrences, transactions, skips }) => {
      const fixedCosts = getMonthlyFixedCosts(
        recurrences.toArray,
        transactions.toArray,
        new Date(2026, 10, 8),
        "2026-11",
        skips.toArray,
      );
      const [endedRecurrence] = fixedCosts.endedRecurrences;
      if (
        fixedCosts.charges.length !== 0 ||
        fixedCosts.chargeCount !== 0 ||
        fixedCosts.totalInCents !== 0n ||
        fixedCosts.endedRecurrences.length !== 1 ||
        endedRecurrence?.id !== recurrenceId ||
        endedRecurrence.endedOn !== today
      ) {
        throw new Error(
          "An ended recurrence with only skipped history must be available from an empty month after relaunch.",
        );
      }

      const history = getBankRecurrenceHistory(
        endedRecurrence,
        today,
        transactions.toArray,
        today,
        skips.toArray,
      );
      if (
        history.length !== 1 ||
        history[0].scheduledDate !== skipped.scheduledDate ||
        history[0].status !== "skipped"
      ) {
        throw new Error("The ended recurrence must retain its skipped charge.");
      }
    },
  );
}

export function testBankRecurrenceCategoryReopen() {
  const skipped = { recurrenceId, scheduledDate: "2026-11-01" };
  const confirmed = { recurrenceId, scheduledDate: "2026-11-22" };

  return testCollectionReopen(
    "lastro-bank-recurrence-category-test",
    createRecurrenceCollections,
    async ({ recurrences, transactions, skips }) => {
      await registerBankRecurrence(
        recurrences,
        recurrenceId,
        terms,
        terms.firstScheduledDate,
      );
      await skipBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        skipped,
        today,
      );
      await confirmBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        { ...confirmed, movementDate: today },
        today,
      );
      await changeBankRecurrenceCategory(
        recurrences,
        recurrenceId,
        "subscriptions",
      );
    },
    async ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(recurrenceId);
      if (recurrence?.category !== "subscriptions") {
        throw new Error("The recurrence must recover its updated category.");
      }

      const charges = getBankRecurrenceHistory(
        recurrence,
        today,
        transactions.toArray,
        "2026-11-15",
        skips.toArray,
      );
      const statusesAndCategories = charges.map(
        ({ status, category }) => `${status}:${category}`,
      );
      if (
        statusesAndCategories.join(",") !==
        "pending:subscriptions,skipped:physical-activity,pending:subscriptions,scheduled:subscriptions,confirmed:physical-activity"
      ) {
        throw new Error(
          "Changing category must update open charges and preserve the categories of skipped and confirmed charges.",
        );
      }

      await reopenBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        skipped,
        today,
      );
    },
    ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(recurrenceId);
      const charge =
        recurrence &&
        getBankRecurrenceCharge(
          recurrence,
          skipped.scheduledDate,
          today,
          transactions.toArray,
          skips.toArray,
        );
      if (charge?.status !== "pending" || charge.category !== "subscriptions") {
        throw new Error(
          "A reopened charge must use the updated recurrence category after relaunch.",
        );
      }
    },
  );
}

export function testBankRecurrenceEndingReopen() {
  const overdue = { recurrenceId, scheduledDate: "2026-10-25" };
  const skipped = { recurrenceId, scheduledDate: "2026-11-01" };
  const futureOpen = { recurrenceId, scheduledDate: "2026-11-15" };
  const futureConfirmed = { recurrenceId, scheduledDate: "2026-11-22" };
  const futureSkipped = { recurrenceId, scheduledDate: "2026-11-29" };
  const reportingDate = new Date(2026, 10, 8);

  return testCollectionReopen(
    "lastro-bank-recurrence-ending-test",
    createRecurrenceCollections,
    async ({ recurrences, transactions, skips }) => {
      await registerBankRecurrence(
        recurrences,
        recurrenceId,
        terms,
        terms.firstScheduledDate,
      );
      for (const charge of [skipped, futureSkipped]) {
        await skipBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          charge,
          today,
        );
      }
      await confirmBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        { ...futureConfirmed, movementDate: today },
        today,
      );

      const [ending, confirmation] = await Promise.allSettled([
        endBankRecurrence(recurrences, recurrenceId, today),
        confirmBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          { ...futureOpen, movementDate: today },
          today,
        ),
      ]);
      if (ending.status === "rejected") throw ending.reason;
      if (confirmation.status !== "rejected") {
        throw new Error(
          "Ending first must prevent confirmation of a cancelled charge.",
        );
      }
      await endBankRecurrence(recurrences, recurrenceId, "2026-11-16");
    },
    async ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(recurrenceId);
      if (recurrence?.endedOn !== today) {
        throw new Error(
          "The original ending date must survive relaunch and a retry.",
        );
      }
      const ledger = transactions.toArray;
      const savedSkips = skips.toArray;
      const history = getBankRecurrenceHistory(
        recurrence,
        today,
        ledger,
        today,
        savedSkips,
      );
      const datesAndStatuses = history.map(
        ({ scheduledDate, status }) => `${scheduledDate}:${status}`,
      );
      if (
        datesAndStatuses.join(",") !==
          "2026-10-25:pending,2026-11-01:skipped,2026-11-08:pending,2026-11-22:confirmed,2026-11-29:skipped" ||
        getNextBankRecurrenceCharge(recurrence, today, ledger, savedSkips)
      ) {
        throw new Error(
          "The ended recurrence must retain due charges, advance outcomes and earlier history.",
        );
      }
      const fixedCosts = getMonthlyFixedCosts(
        [recurrence],
        ledger,
        reportingDate,
        "2026-11",
        savedSkips,
      );
      const statement = getBankStatement({
        accounts: [account],
        recurrences: [recurrence],
        transactions: ledger,
        skips: savedSkips,
        today: reportingDate,
      });
      if (
        fixedCosts.chargeCount !== 2 ||
        fixedCosts.totalInCents !== 15_000n ||
        statement.overdueCharges[0]?.scheduledDate !== overdue.scheduledDate ||
        statement.openCharges.length !== 1 ||
        statement.openCharges[0].scheduledDate !== today ||
        ledger.length !== 1
      ) {
        throw new Error(
          "Statements and monthly fixed costs must keep eligible charges and remove cancelled charges.",
        );
      }

      const [reopenFuture, skipFuture] = await Promise.allSettled([
        reopenBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          futureSkipped,
          today,
        ),
        skipBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          futureOpen,
          today,
        ),
      ]);
      if (
        reopenFuture.status !== "rejected" ||
        skipFuture.status !== "rejected"
      ) {
        throw new Error(
          "Charges after the end date cannot be reopened or skipped.",
        );
      }

      await reopenBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        skipped,
        today,
      );
      await confirmBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        { ...overdue, movementDate: today },
        today,
      );
      const earlyDebit = ledger.find(
        ({ recurrenceCharge }) =>
          recurrenceCharge?.scheduledDate === futureConfirmed.scheduledDate,
      );
      if (!earlyDebit) throw new Error("Could not recover the early debit.");
      await undoBankRecurrenceConfirmation(
        recurrences,
        transactions,
        earlyDebit.id,
      );
      await registerBankRecurrence(
        recurrences,
        "replacement",
        {
          ...terms,
          accountId: "replacement-account",
          amountInCents: 8_000,
          frequency: "monthly",
          firstScheduledDate: today,
        },
        today,
      );
    },
    ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(recurrenceId);
      const replacement = recurrences.get("replacement");
      if (recurrence?.endedOn !== today || !replacement) {
        throw new Error(
          "The ended series and its replacement must both survive relaunch.",
        );
      }
      const ledger = transactions.toArray;
      const savedSkips = skips.toArray;
      const undoneCharge = getBankRecurrenceCharge(
        recurrence,
        futureConfirmed.scheduledDate,
        today,
        ledger,
        savedSkips,
      );
      const history = getBankRecurrenceHistory(
        recurrence,
        today,
        ledger,
        today,
        savedSkips,
      );
      if (
        undoneCharge?.status !== "cancelled" ||
        ledger.length !== 1 ||
        history.map(({ status }) => status).join(",") !==
          "confirmed,pending,pending,skipped"
      ) {
        throw new Error(
          "Undoing the early confirmation must remove its debit and leave a cancelled charge detail.",
        );
      }
      const replacementCharge = getBankRecurrenceCharge(
        replacement,
        "2026-12-08",
        today,
      );
      if (
        replacementCharge?.status !== "scheduled" ||
        replacementCharge.accountId !== "replacement-account" ||
        replacementCharge.amountInCents !== 8_000 ||
        history[0].accountId !== account.id ||
        history[0].amountInCents !== 7_500
      ) {
        throw new Error(
          "A replacement must use its own terms and retain the old series history.",
        );
      }
    },
  );
}
