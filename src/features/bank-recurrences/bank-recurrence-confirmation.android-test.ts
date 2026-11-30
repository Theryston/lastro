import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getBankOverview } from "../bank-accounts/bank-overview";
import { getBankStatement } from "../bank-accounts/bank-statement";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getRecentBankTransactions } from "../bank-transactions/bank-transaction-order";
import {
  getBankRecurrenceCharges,
  getNextBankRecurrenceCharge,
} from "./bank-recurrence";
import {
  createBankRecurrenceCollection,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import { confirmBankRecurrenceCharge } from "./bank-recurrence-confirmation";
import { createBankRecurrenceSkipCollection } from "./bank-recurrence-skip-collection";

export function testBankRecurrenceConfirmationReopen() {
  const checking = {
    id: "checking-account",
    name: "Checking",
    type: "checking",
    registrationOrder: 1,
  } as const;
  const savings = {
    id: "savings-account",
    name: "Savings",
    type: "savings",
    registrationOrder: 2,
  } as const;
  const charge = {
    recurrenceId: "swimming",
    scheduledDate: "2026-11-03",
    movementDate: "2026-10-29",
  };
  const today = "2026-10-31";

  return testCollectionReopen(
    "lastro-bank-recurrence-confirmation-test",
    (persistence) => {
      const recurrences = createBankRecurrenceCollection(persistence);
      const transactions = createBankTransactionCollection(persistence);
      const skips = createBankRecurrenceSkipCollection(persistence);
      return {
        recurrences,
        transactions,
        skips,
        async preload() {
          await recurrences.preload();
          await transactions.preload();
          await skips.preload();
        },
        async cleanup() {
          await recurrences.cleanup();
          await transactions.cleanup();
          await skips.cleanup();
        },
      };
    },
    async ({ recurrences, transactions, skips }) => {
      await registerBankRecurrence(
        recurrences,
        charge.recurrenceId,
        {
          accountId: checking.id,
          description: "Swimming",
          category: "physical-activity",
          amountInCents: 7_520,
          frequency: "weekly",
          firstScheduledDate: charge.scheduledDate,
        },
        today,
      );

      try {
        await confirmBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          { ...charge, movementDate: "2026-11-01" },
          today,
        );
        throw new Error("Cannot confirm a debit using a future date.");
      } catch (error: unknown) {
        if (
          !(error instanceof Error) ||
          error.message !== "Enter a valid debit date on or before today."
        ) {
          throw error;
        }
      }

      const [debit, retriedDebit] = await Promise.all([
        confirmBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          charge,
          today,
        ),
        confirmBankRecurrenceCharge(
          recurrences,
          transactions,
          skips,
          { ...charge, movementDate: today },
          today,
        ),
      ]);

      if (
        debit.id !== retriedDebit.id ||
        retriedDebit.movementDate !== charge.movementDate
      ) {
        throw new Error(
          "Retrying confirmation must recover the original debit.",
        );
      }
    },
    ({ recurrences, transactions }) => {
      const recurrence = recurrences.get(charge.recurrenceId);
      if (!recurrence || recurrence.firstScheduledDate !== "2026-11-03") {
        throw new Error("Early confirmation must keep the original schedule.");
      }

      const ledger = transactions.toArray;
      const [first, second] = getBankRecurrenceCharges([recurrence], {
        from: "2026-11-01",
        through: "2026-11-10",
        today,
        transactions: ledger,
      });
      if (
        ledger.length !== 1 ||
        first?.scheduledDate !== "2026-11-03" ||
        first.status !== "confirmed" ||
        first.transactionId !== ledger[0].id ||
        first.movementDate !== "2026-10-29" ||
        second?.scheduledDate !== "2026-11-10" ||
        second.status !== "scheduled" ||
        getNextBankRecurrenceCharge(recurrence, today, ledger)
          ?.scheduledDate !== "2026-11-10"
      ) {
        throw new Error(
          "Reopening must recover the confirmed outcome, one linked debit and the next charge.",
        );
      }

      const [debit] = ledger;
      if (
        debit.direction !== "debit" ||
        debit.amountInCents !== 7_520 ||
        debit.accountId !== checking.id ||
        debit.category !== "physical-activity" ||
        debit.description !== "Swimming"
      ) {
        throw new Error("The recorded debit must use the fixed cost terms.");
      }

      const accounts = [checking, savings];
      const reportingDate = new Date(2026, 9, 31);
      const statementOptions = {
        accounts,
        transactions: ledger,
        recurrences: [recurrence],
        today: reportingDate,
      };
      for (const scope of [accounts, [checking], [savings]]) {
        const { summary } = getBankStatement({
          ...statementOptions,
          accounts: scope,
        });
        const expected = scope.includes(checking) ? 7_520n : 0n;
        if (
          summary?.movements.length !== (expected ? 1 : 0) ||
          summary.outflowsInCents !== expected ||
          summary.balanceInCents !== -expected
        ) {
          throw new Error(
            "October statements must debit only the paying account.",
          );
        }
      }

      const scheduledMonth = getBankStatement({
        ...statementOptions,
        requestedMonth: "2026-11",
      });
      if (scheduledMonth.openCharges[0]?.scheduledDate !== "2026-11-10") {
        throw new Error(
          "The scheduled month must omit the confirmed charge and keep the next occurrence open.",
        );
      }

      const overview = getBankOverview(accounts, ledger, reportingDate);
      if (
        overview.balanceInCents !== -7_520n ||
        overview.outflowsInCents !== 7_520n ||
        overview.dailyBalances[27]?.balanceInCents !== 0n ||
        overview.dailyBalances[28]?.balanceInCents !== -7_520n ||
        getRecentBankTransactions(ledger)[0]?.id !== debit.id
      ) {
        throw new Error(
          "Overview must count the debit once on its actual date.",
        );
      }
    },
  );
}
