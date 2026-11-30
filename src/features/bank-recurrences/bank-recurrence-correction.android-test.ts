import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getBankOverview } from "../bank-accounts/bank-overview";
import { getBankStatement } from "../bank-accounts/bank-statement";
import {
  createBankTransactionCollection,
  insertBankTransaction,
} from "../bank-transactions/bank-transaction-collection";
import {
  getBankRecurrenceCharge,
  getBankRecurrenceDebitId,
} from "./bank-recurrence";
import {
  createBankRecurrenceCollection,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import {
  confirmBankRecurrenceCharge,
  correctBankRecurrenceDebitDate,
  undoBankRecurrenceConfirmation,
} from "./bank-recurrence-confirmation";
import { createBankRecurrenceSkipCollection } from "./bank-recurrence-skip-collection";

export function testBankRecurrenceCorrectionReopen() {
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
  const accounts = [checking, savings];
  const link = { recurrenceId: "water-bill", scheduledDate: "2026-11-03" };
  const today = "2026-11-16";
  const reportingDate = new Date(2026, 10, 16);
  const debitId = getBankRecurrenceDebitId(link);

  return testCollectionReopen(
    "lastro-bank-recurrence-correction-test",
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
      await insertBankTransaction(transactions, "opening-transfer", {
        direction: "credit",
        category: "transfers",
        accountId: checking.id,
        description: "Opening transfer",
        amountInCents: 20_000,
        movementDate: "2026-11-01",
      });
      await registerBankRecurrence(
        recurrences,
        link.recurrenceId,
        {
          accountId: checking.id,
          description: "Water bill",
          category: "housing",
          amountInCents: 7_520,
          frequency: "monthly",
          firstScheduledDate: link.scheduledDate,
        },
        "2026-10-01",
      );
      await confirmBankRecurrenceCharge(
        recurrences,
        transactions,
        skips,
        { ...link, movementDate: "2026-10-29" },
        today,
      );
    },
    async ({ recurrences, transactions }) => {
      if (transactions.get(debitId)?.movementDate !== "2026-10-29") {
        throw new Error("The early confirmation must survive reopening.");
      }
      await correctBankRecurrenceDebitDate(
        recurrences,
        transactions,
        debitId,
        "2026-11-08",
        today,
      );
    },
    async ({ recurrences, transactions }) => {
      const recurrence = recurrences.get(link.recurrenceId);
      const debit = transactions.get(debitId);
      if (
        transactions.toArray.length !== 2 ||
        !recurrence ||
        debit?.direction !== "debit" ||
        debit.recurrenceCharge?.recurrenceId !== "water-bill" ||
        debit.recurrenceCharge.scheduledDate !== "2026-11-03" ||
        debit.registrationOrder !== 2 ||
        debit.accountId !== checking.id ||
        debit.description !== "Water bill" ||
        debit.category !== "housing" ||
        debit.amountInCents !== 7_520 ||
        debit.movementDate !== "2026-11-08"
      ) {
        throw new Error(
          "Reopening must recover only the corrected debit date.",
        );
      }

      const charge = getBankRecurrenceCharge(
        recurrence,
        link.scheduledDate,
        today,
        transactions.toArray,
      );
      if (
        charge?.status !== "confirmed" ||
        charge.transactionId !== debitId ||
        charge.scheduledDate !== "2026-11-03" ||
        charge.movementDate !== "2026-11-08"
      ) {
        throw new Error("Correction must keep the original confirmed charge.");
      }

      for (const scope of [accounts, [checking]]) {
        const statement = {
          accounts: scope,
          transactions: transactions.toArray,
          recurrences: [recurrence],
          today: reportingDate,
        };
        const october = getBankStatement({
          ...statement,
          requestedMonth: "2026-10",
        });
        const november = getBankStatement(statement);
        if (
          october.month !== "2026-10" ||
          october.previousMonth !== undefined ||
          october.nextMonth !== "2026-11" ||
          october.summary?.movements.length !== 0 ||
          october.summary.outflowsInCents !== 0n ||
          october.summary.balanceInCents !== 0n ||
          november.summary?.movements[0]?.id !== debitId ||
          november.summary.outflowsInCents !== 7_520n ||
          november.summary.balanceInCents !== 12_480n
        ) {
          throw new Error(
            "Both bank statements must move the corrected debit.",
          );
        }
      }
      const overview = getBankOverview(
        accounts,
        transactions.toArray,
        reportingDate,
      );
      if (
        overview.balanceInCents !== 12_480n ||
        overview.outflowsInCents !== 7_520n ||
        overview.dailyBalances[6]?.balanceInCents !== 20_000n ||
        overview.dailyBalances[7]?.balanceInCents !== 12_480n
      ) {
        throw new Error("Overview must use the corrected date and month.");
      }

      await undoBankRecurrenceConfirmation(recurrences, transactions, debitId);
    },
    async ({ recurrences, transactions, skips }) => {
      const recurrence = recurrences.get(link.recurrenceId);
      const ledger = transactions.toArray;
      if (!recurrence || ledger.length !== 1 || transactions.has(debitId)) {
        throw new Error("Undo must remove only the confirmed debit on reopen.");
      }

      for (const [date, status] of [
        ["2026-11-01", "scheduled"],
        [today, "pending"],
      ] as const) {
        const charge = getBankRecurrenceCharge(
          recurrence,
          link.scheduledDate,
          date,
          ledger,
        );
        if (
          charge?.status !== status ||
          charge.scheduledDate !== "2026-11-03"
        ) {
          throw new Error("Undo must restore the charge on its original date.");
        }
      }

      for (const scope of [accounts, [checking]]) {
        const statement = getBankStatement({
          accounts: scope,
          transactions: ledger,
          recurrences: [recurrence],
          today: reportingDate,
        });
        if (
          statement.summary?.movements[0]?.id !== "opening-transfer" ||
          statement.summary.movements.length !== 1 ||
          statement.summary.outflowsInCents !== 0n ||
          statement.summary.balanceInCents !== 20_000n ||
          statement.openCharges[0]?.status !== "pending"
        ) {
          throw new Error("Both bank statements must remove the undone debit.");
        }
      }
      const overview = getBankOverview(accounts, ledger, reportingDate);
      if (
        overview.balanceInCents !== 20_000n ||
        overview.outflowsInCents !== 0n
      ) {
        throw new Error("Overview must stop counting the undone debit.");
      }

      const charge = { ...link, movementDate: today };
      const [first, retry] = await Promise.all([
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
          charge,
          today,
        ),
      ]);
      if (first.id !== debitId || retry.id !== debitId) {
        throw new Error(
          "The restored charge must confirm once with its original identity.",
        );
      }
    },
    ({ transactions }) => {
      if (
        transactions.toArray.length !== 2 ||
        transactions.get(debitId)?.movementDate !== today
      ) {
        throw new Error("Reopening must recover exactly one new confirmation.");
      }
    },
  );
}
