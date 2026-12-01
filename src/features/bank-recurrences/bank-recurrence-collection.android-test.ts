import { formatLocalDateInput } from "../../shared/finance/local-date";
import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { summarizeBankMovements } from "../bank-transactions/bank-movement-summary";
import { createBankTransactionCollection } from "../bank-transactions/bank-transaction-collection";
import { getBankRecurrenceCharges } from "./bank-recurrence";
import {
  createBankRecurrenceCollection,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import { reviewBankRecurrence } from "./bank-recurrence-entry";
import { testBankRecurrenceSchedule } from "./bank-recurrence-schedule.android-test";

export function testBankRecurrenceDatabaseReopen() {
  testBankRecurrenceSchedule();

  const account = {
    id: "checking-account",
    type: "checking",
    name: "Checking",
    registrationOrder: 1,
  } as const;
  const today = "2026-12-01";
  const firstDate = "2026-09-30";
  const reviewed = reviewBankRecurrence(
    {
      accountId: account.id,
      amount: "75,20",
      description: " Swimming ",
      category: "physical-activity",
      frequency: "monthly",
      date: formatLocalDateInput(firstDate),
    },
    [account],
  );

  if (!reviewed.recurrence) {
    throw new Error(
      "A bank recurrence starting months ago must be reviewable.",
    );
  }
  const { recurrence: expected } = reviewed;

  return testCollectionReopen(
    "lastro-bank-recurrence-test",
    (persistence) => {
      const recurrences = createBankRecurrenceCollection(persistence);
      const transactions = createBankTransactionCollection(persistence);
      return {
        recurrences,
        transactions,
        async preload() {
          await recurrences.preload();
          await transactions.preload();
        },
        async cleanup() {
          await recurrences.cleanup();
          await transactions.cleanup();
        },
      };
    },
    async ({ recurrences }) => {
      await registerBankRecurrence(recurrences, "swimming", expected);
    },
    ({ recurrences, transactions }) => {
      const recovered = recurrences.get("swimming");
      if (
        recovered?.accountId !== account.id ||
        recovered.description !== "Swimming" ||
        recovered.amountInCents !== 7_520 ||
        recovered.category !== "physical-activity" ||
        recovered.frequency !== "monthly" ||
        recovered.firstScheduledDate !== firstDate
      ) {
        throw new Error(
          "The fixed cost's reviewed terms must survive reopening.",
        );
      }

      const charges = getBankRecurrenceCharges(recurrences.toArray, {
        from: firstDate,
        through: "2026-12-30",
        today,
      });
      if (
        charges
          .map(({ scheduledDate, status }) => `${scheduledDate}:${status}`)
          .join(",") !==
        "2026-09-30:pending,2026-10-30:pending,2026-11-30:pending,2026-12-30:scheduled"
      ) {
        throw new Error(
          "The saved schedule must recover with current statuses.",
        );
      }

      const ledger = summarizeBankMovements(
        transactions.toArray,
        firstDate,
        "2026-12-30",
      );
      if (
        ledger.movements.length !== 0 ||
        ledger.balanceInCents !== 0n ||
        ledger.outflowsInCents !== 0n
      ) {
        throw new Error(
          "Saving a recurrence must leave the bank ledger unchanged.",
        );
      }
    },
  );
}
