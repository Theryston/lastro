import {
  getBankRecurrenceCharges,
  type BankRecurrence,
} from "./bank-recurrence";

export function testBankRecurrenceSchedule() {
  const weekly: BankRecurrence = {
    id: "weekly",
    accountId: "current-account",
    description: "Weekly groceries",
    category: "groceries",
    amountInCents: 8_000,
    frequency: "weekly",
    firstScheduledDate: "2026-10-31",
  };

  const charges = getBankRecurrenceCharges([weekly], {
    from: "2026-10-30",
    through: "2026-11-20",
    today: "2026-10-31",
  }).map(({ scheduledDate, status }) => [scheduledDate, status]);

  if (
    JSON.stringify(charges) !==
    JSON.stringify([
      ["2026-10-31", "pending"],
      ["2026-11-07", "scheduled"],
      ["2026-11-14", "scheduled"],
    ])
  ) {
    throw new Error("Weekly charges must retain their weekday across months.");
  }

  const monthly: BankRecurrence = {
    ...weekly,
    id: "monthly",
    frequency: "monthly",
    firstScheduledDate: "2026-01-31",
  };
  const monthlyDates = getBankRecurrenceCharges([monthly], {
    from: "2026-02-01",
    through: "2026-04-30",
    today: "2026-04-30",
  }).map(({ scheduledDate }) => scheduledDate);

  if (monthlyDates.join(",") !== "2026-02-28,2026-03-31,2026-04-30") {
    throw new Error(
      "Monthly charges must return to their original day after a short month.",
    );
  }

  const annual: BankRecurrence = {
    ...weekly,
    id: "annual",
    frequency: "annual",
    firstScheduledDate: "2024-02-29",
  };
  const annualDates = getBankRecurrenceCharges([annual], {
    from: "2027-01-01",
    through: "2028-12-31",
    today: "2027-01-01",
  }).map(({ scheduledDate }) => scheduledDate);

  if (annualDates.join(",") !== "2027-02-28,2028-02-29") {
    throw new Error(
      "Annual charges must return to 29 February in a leap year.",
    );
  }
}
