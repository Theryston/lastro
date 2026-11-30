import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import {
  getBankRecurrenceCharges,
  isOpenBankRecurrenceCharge,
  type BankRecurrence,
  type BankRecurrenceSkip,
} from "../bank-recurrences/bank-recurrence";
import {
  getBankTransactionsForAccounts,
  summarizeBankMovements,
} from "../bank-transactions/bank-movement-summary";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import { compareBankTransactionsByRecency } from "../bank-transactions/bank-transaction-order";
import type { BankAccount } from "./bank-account";

function shiftMonth(month: string, offset: -1 | 1) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function getMonthEnd(month: string) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.toISOString().slice(0, 10);
}

export function getBankStatement({
  accounts,
  transactions,
  recurrences,
  skips,
  today,
  requestedMonth,
}: {
  accounts: readonly BankAccount[];
  transactions: readonly BankTransaction[];
  recurrences: readonly BankRecurrence[];
  skips?: readonly BankRecurrenceSkip[];
  today: Date;
  requestedMonth?: string;
}) {
  const accountIds = new Set(accounts.map(({ id }) => id));
  const scopedRecurrences = recurrences.filter(({ accountId }) =>
    accountIds.has(accountId),
  );
  const scopedTransactions = getBankTransactionsForAccounts(
    accounts,
    transactions,
  );
  const todayKey = getLocalDateKey(today);
  const currentMonth = todayKey.slice(0, 7);
  const earliestMovementMonth = scopedTransactions.reduce(
    (earliest, { movementDate }) => {
      const movementMonth = movementDate.slice(0, 7);
      return movementMonth < earliest ? movementMonth : earliest;
    },
    currentMonth,
  );
  const earliestMonth = scopedRecurrences.reduce(
    (earliest, { firstScheduledDate }) => {
      const scheduledMonth = firstScheduledDate.slice(0, 7);
      return scheduledMonth < earliest ? scheduledMonth : earliest;
    },
    earliestMovementMonth,
  );

  const month =
    requestedMonth && isLocalDateKey(`${requestedMonth}-01`)
      ? requestedMonth
      : currentMonth;

  const firstDate = `${month}-01`;
  const lastDate = getMonthEnd(month);
  const range = {
    from: firstDate,
    through: lastDate,
    today: todayKey,
    transactions: scopedTransactions,
    skips,
  };
  const openCharges = getBankRecurrenceCharges(scopedRecurrences, range).filter(
    isOpenBankRecurrenceCharge,
  );
  const overdueCharges =
    month === currentMonth && earliestMonth < currentMonth
      ? getBankRecurrenceCharges(scopedRecurrences, {
          ...range,
          from: `${earliestMonth}-01`,
          through: getMonthEnd(shiftMonth(month, -1)),
        }).filter(({ status }) => status === "pending")
      : [];
  const reportingDate = month === currentMonth ? todayKey : lastDate;
  const summary =
    month <= currentMonth
      ? {
          ...summarizeBankMovements(
            scopedTransactions,
            firstDate,
            reportingDate,
          ),
          reportingDate,
        }
      : undefined;
  summary?.movements.sort(compareBankTransactionsByRecency);

  return {
    summary,
    openCharges,
    overdueCharges,
    month,
    firstDate,
    previousMonth: month > earliestMonth ? shiftMonth(month, -1) : undefined,
    nextMonth: month < "9999-12" ? shiftMonth(month, 1) : undefined,
  };
}
