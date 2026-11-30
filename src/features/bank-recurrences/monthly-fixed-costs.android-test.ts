import type { BankTransaction } from "../bank-transactions/bank-transaction";
import {
  getBankRecurrenceDebitId,
  type BankRecurrence,
} from "./bank-recurrence";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";

export function testMonthlyFixedCosts() {
  const weekly: BankRecurrence = {
    id: "swimming",
    accountId: "checking-account",
    description: "Swimming",
    category: "physical-activity",
    amountInCents: 7_520,
    frequency: "weekly",
    firstScheduledDate: "2026-11-01",
  };
  const today = new Date(2026, 10, 15);
  const current = getMonthlyFixedCosts([weekly], [], today);
  const scheduledDates = current.charges
    .map(({ scheduledDate }) => scheduledDate)
    .join(",");

  if (
    current.month !== "2026-11" ||
    current.previousMonth !== "2026-10" ||
    current.nextMonth !== "2026-12" ||
    current.chargeCount !== 5 ||
    current.totalInCents !== 37_600n ||
    scheduledDates !== "2026-11-01,2026-11-08,2026-11-15,2026-11-22,2026-11-29"
  ) {
    throw new Error("A weekly fixed cost can count five charges in a month.");
  }

  const link = { recurrenceId: weekly.id, scheduledDate: "2026-11-01" };
  const earlyDebit: BankTransaction = {
    id: getBankRecurrenceDebitId(link),
    registrationOrder: 1,
    direction: "debit",
    recurrenceCharge: link,
    accountId: weekly.accountId,
    description: weekly.description,
    category: weekly.category,
    amountInCents: 7_520,
    movementDate: "2026-10-29",
  };
  const october = getMonthlyFixedCosts(
    [weekly],
    [earlyDebit],
    today,
    "2026-10",
  );
  const november = getMonthlyFixedCosts(
    [weekly],
    [earlyDebit],
    today,
    "2026-11",
  );
  const first = november.charges[0];

  if (
    october.month !== "2026-10" ||
    october.totalInCents !== 0n ||
    october.chargeCount !== 0 ||
    october.charges.length !== 0 ||
    november.totalInCents !== 37_600n ||
    november.chargeCount !== 5 ||
    first?.scheduledDate !== "2026-11-01" ||
    first.status !== "confirmed" ||
    first.movementDate !== "2026-10-29" ||
    november.charges.map(({ status }) => status).join(",") !==
      "confirmed,pending,pending,scheduled,scheduled"
  ) {
    throw new Error("An early debit must count only in its scheduled month.");
  }
}
