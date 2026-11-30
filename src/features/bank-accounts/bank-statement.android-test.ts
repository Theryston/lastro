import type { BankRecurrence } from "../bank-recurrences/bank-recurrence";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import type { BankAccount } from "./bank-account";
import { getBankOverview } from "./bank-overview";
import { getBankStatement } from "./bank-statement";

const checking: BankAccount = {
  id: "checking",
  name: "Checking",
  type: "checking",
  registrationOrder: 1,
};
const savings: BankAccount = {
  id: "savings",
  name: "Savings",
  type: "savings",
  registrationOrder: 2,
};
const rent: BankRecurrence = {
  id: "rent",
  accountId: checking.id,
  description: "Rent",
  category: "housing",
  amountInCents: 7_000,
  frequency: "monthly",
  firstScheduledDate: "2026-09-15",
};
const subscription: BankRecurrence = {
  id: "subscription",
  accountId: savings.id,
  description: "Annual subscription",
  category: "subscriptions",
  amountInCents: 4_000,
  frequency: "annual",
  firstScheduledDate: "2026-11-18",
};
const fixture = {
  accounts: [checking, savings],
  recurrences: [rent, subscription],
  transactions: [
    {
      id: "transfer",
      direction: "credit",
      accountId: checking.id,
      amountInCents: 10_000,
      description: "Received transfer",
      category: "transfers",
      movementDate: "2026-09-20",
      registrationOrder: 1,
    },
    {
      id: "one-off",
      direction: "debit",
      accountId: savings.id,
      amountInCents: 2_000,
      description: "Groceries",
      category: "groceries",
      movementDate: "2026-11-04",
      registrationOrder: 2,
    },
  ] satisfies BankTransaction[],
  today: new Date(2026, 10, 15),
};

export function testBankStatementProjection(
  options: Parameters<typeof getBankStatement>[0] = fixture,
) {
  const current = getBankStatement(options);
  const rows = current.openCharges.map(
    ({ recurrenceId, scheduledDate, status }) => [
      recurrenceId,
      scheduledDate,
      status,
    ],
  );
  if (
    JSON.stringify(rows) !==
    JSON.stringify([
      [rent.id, "2026-11-15", "pending"],
      [subscription.id, "2026-11-18", "scheduled"],
    ])
  ) {
    throw new Error(
      "The consolidated statement must show both accounts' open charges by scheduled date.",
    );
  }

  const checkingAccounts = options.accounts.filter(
    ({ id }) => id === checking.id,
  );
  const checkingStatement = getBankStatement({
    ...options,
    accounts: checkingAccounts,
  });
  if (
    checkingStatement.openCharges.length !== 1 ||
    checkingStatement.openCharges[0].recurrenceId !== rent.id ||
    checkingStatement.summary?.balanceInCents !== 10_000n ||
    checkingStatement.summary.outflowsInCents !== 0n
  ) {
    throw new Error(
      "An account statement must show only that account's charges and completed movements.",
    );
  }

  const overview = getBankOverview(
    options.accounts,
    options.transactions,
    options.today,
  );
  if (
    current.summary?.balanceInCents !== 8_000n ||
    current.summary.inflowsInCents !== 0n ||
    current.summary.outflowsInCents !== 2_000n ||
    current.summary.movements.map(({ id }) => id).join(",") !== "one-off" ||
    overview.balanceInCents !== 8_000n ||
    overview.outflowsInCents !== 2_000n ||
    overview.dailyBalances.at(-1)?.balanceInCents !== 8_000n
  ) {
    throw new Error(
      "The statement and Overview must calculate balances and cash flow from completed movements.",
    );
  }

  const overdue = current.overdueCharges
    .map(({ scheduledDate }) => scheduledDate)
    .join(",");
  if (overdue !== "2026-09-15,2026-10-15") {
    throw new Error(
      "The current statement must list earlier pending charges by scheduled date.",
    );
  }
  const october = getBankStatement({
    ...options,
    requestedMonth: current.previousMonth,
  });
  if (
    october.month !== "2026-10" ||
    october.openCharges[0]?.scheduledDate !== "2026-10-15" ||
    october.overdueCharges.length !== 0 ||
    october.previousMonth !== "2026-09" ||
    october.summary?.balanceInCents !== 10_000n ||
    october.summary.outflowsInCents !== 0n
  ) {
    throw new Error(
      "Older charges must appear in their original month alongside the historical balance.",
    );
  }

  const december = getBankStatement({
    ...options,
    requestedMonth: current.nextMonth,
  });
  if (
    december.month !== "2026-12" ||
    december.openCharges[0]?.scheduledDate !== "2026-12-15" ||
    december.summary
  ) {
    throw new Error(
      "A future statement must show recurring charges without a projected balance.",
    );
  }
  const empty = getBankStatement({
    ...options,
    accounts: options.accounts.filter(({ id }) => id === savings.id),
    requestedMonth: december.month,
  });
  if (
    empty.month !== "2026-12" ||
    empty.openCharges.length ||
    empty.nextMonth !== "2027-01"
  ) {
    throw new Error("Future navigation must include months without charges.");
  }
}

export async function testBankStatementRecurrencesReopen() {
  const [
    { testCollectionReopen },
    { createBankAccountCollection },
    { createBankRecurrenceCollection, registerBankRecurrence },
    { createBankTransactionCollection },
  ] = await Promise.all([
    import("../../shared/persistence/test-collection-reopen.android-test"),
    import("./bank-account-collection"),
    import("../bank-recurrences/bank-recurrence-collection"),
    import("../bank-transactions/bank-transaction-collection"),
  ]);

  return testCollectionReopen(
    "lastro-bank-statement-test",
    (persistence) => {
      const accounts = createBankAccountCollection(persistence);
      const recurrences = createBankRecurrenceCollection(persistence);
      const transactions = createBankTransactionCollection(persistence);
      return {
        accounts,
        recurrences,
        transactions,
        async preload() {
          await accounts.preload();
          await recurrences.preload();
          await transactions.preload();
        },
        async cleanup() {
          await accounts.cleanup();
          await recurrences.cleanup();
          await transactions.cleanup();
        },
      };
    },
    async ({ accounts, recurrences, transactions }) => {
      await accounts.insert(fixture.accounts).when("settled");
      await transactions.insert(fixture.transactions).when("settled");
      for (const recurrence of fixture.recurrences) {
        await registerBankRecurrence(
          recurrences,
          recurrence.id,
          recurrence,
          recurrence.firstScheduledDate,
        );
      }
    },
    ({ accounts, recurrences, transactions }) => {
      testBankStatementProjection({
        accounts: accounts.toArray,
        recurrences: recurrences.toArray,
        transactions: transactions.toArray,
        today: fixture.today,
      });
    },
  );
}
