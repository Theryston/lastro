import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getBankStatement } from "../bank-accounts/bank-statement";
import {
  createBankTransactionCollection,
  insertBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import {
  getBankRecurrenceHistory,
  getNextBankRecurrenceCharge,
} from "./bank-recurrence";
import {
  createBankRecurrenceCollection,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import { confirmBankRecurrenceCharge } from "./bank-recurrence-confirmation";
import {
  createBankRecurrenceSkipCollection,
  reopenBankRecurrenceCharge,
  skipBankRecurrenceCharge,
} from "./bank-recurrence-skip-collection";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";

export function testBankRecurrenceSkipReopen() {
  const account = {
    id: "checking-account",
    name: "Checking",
    type: "checking",
    registrationOrder: 1,
  } as const;
  const today = "2026-11-15";
  const reportingDate = new Date(2026, 10, 15);
  const overdue = { recurrenceId: "swimming", scheduledDate: "2026-10-25" };
  const scheduled = { recurrenceId: "swimming", scheduledDate: "2026-11-22" };

  return testCollectionReopen(
    "lastro-bank-recurrence-skip-test",
    (persistence) => {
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
    },
    async ({ recurrences, transactions, skips }) => {
      await registerBankRecurrence(
        recurrences,
        overdue.recurrenceId,
        {
          accountId: account.id,
          description: "Swimming",
          category: "physical-activity",
          amountInCents: 7_520,
          frequency: "weekly",
          firstScheduledDate: overdue.scheduledDate,
        },
        overdue.scheduledDate,
      );

      await skipBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        overdue,
        today,
      );
      const [skip, confirmation] = await Promise.allSettled([
        skipBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          scheduled,
          today,
        ),
        confirmBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          { ...scheduled, movementDate: today },
          today,
        ),
      ]);
      if (skip.status !== "fulfilled") throw skip.reason;
      if (
        confirmation.status !== "rejected" ||
        !(confirmation.reason instanceof Error) ||
        confirmation.reason.message !== "This charge cannot be confirmed." ||
        transactions.toArray.length !== 0
      ) {
        throw new Error(
          "Skipping must leave the ledger empty and block confirmation.",
        );
      }

      await insertBankTransaction(transactions, "one-off-swimming", {
        accountId: account.id,
        direction: "debit",
        description: "One-off swimming expense",
        category: "physical-activity",
        amountInCents: 9_130,
        movementDate: today,
      });
    },
    async ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(overdue.recurrenceId);
      if (!recurrence) throw new Error("Could not recover the recurrence.");
      const ledger = transactions.toArray;
      const savedSkips = skips.toArray;
      const october = getMonthlyFixedCosts(
        [recurrence],
        ledger,
        reportingDate,
        "2026-10",
        savedSkips,
      );
      const november = getMonthlyFixedCosts(
        [recurrence],
        ledger,
        reportingDate,
        "2026-11",
        savedSkips,
      );
      if (
        october.chargeCount !== 0 ||
        october.totalInCents !== 0n ||
        november.chargeCount !== 4 ||
        november.totalInCents !== 30_080n ||
        november.charges.map(({ scheduledDate }) => scheduledDate).join(",") !==
          "2026-11-01,2026-11-08,2026-11-15,2026-11-29"
      ) {
        throw new Error(
          "Skipped charges must drop out of monthly totals without shifting their series.",
        );
      }

      const statement = getBankStatement({
        accounts: [account],
        recurrences: [recurrence],
        transactions: ledger,
        skips: savedSkips,
        today: reportingDate,
      });
      const nextCharge = getNextBankRecurrenceCharge(
        recurrence,
        today,
        ledger,
        savedSkips,
      );
      if (
        statement.overdueCharges.length !== 0 ||
        statement.openCharges.some(
          ({ scheduledDate }) => scheduledDate === scheduled.scheduledDate,
        ) ||
        statement.summary?.movements.length !== 1 ||
        statement.summary.outflowsInCents !== 9_130n ||
        nextCharge?.scheduledDate !== "2026-11-29" ||
        nextCharge.amountInCents !== 7_520
      ) {
        throw new Error(
          "The bank statement must show the one-off debit separately and the next open charge must keep its fixed amount.",
        );
      }

      const history = getBankRecurrenceHistory(
        recurrence,
        today,
        ledger,
        today,
        savedSkips,
      );
      for (const { scheduledDate } of [overdue, scheduled]) {
        const charge = history.find(
          (item) => item.scheduledDate === scheduledDate,
        );
        if (
          charge?.status !== "skipped" ||
          charge.category !== "physical-activity"
        ) {
          throw new Error(
            "History must recover past and future skipped charges with their categories.",
          );
        }
        await reopenBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          charge,
          today,
        );
      }
    },
    ({ recurrences, transactions, skips }) => {
      const rows = recurrences.toArray;
      const ledger = transactions.toArray;
      const savedSkips = skips.toArray;
      const october = getMonthlyFixedCosts(
        rows,
        ledger,
        reportingDate,
        "2026-10",
        savedSkips,
      );
      const november = getMonthlyFixedCosts(
        rows,
        ledger,
        reportingDate,
        "2026-11",
        savedSkips,
      );
      if (
        october.chargeCount !== 1 ||
        october.totalInCents !== 7_520n ||
        october.charges[0]?.status !== "pending" ||
        november.chargeCount !== 5 ||
        november.totalInCents !== 37_600n ||
        november.charges[3]?.scheduledDate !== scheduled.scheduledDate ||
        november.charges[3]?.status !== "scheduled" ||
        ledger.length !== 1 ||
        ledger[0].recurrenceCharge !== undefined
      ) {
        throw new Error(
          "Reopening must durably return both charges to their original months.",
        );
      }
    },
  );
}
