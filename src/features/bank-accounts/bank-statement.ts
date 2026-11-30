import { getLocalDateKey } from "../../shared/finance/local-date";
import { summarizeBankMovements } from "../bank-transactions/bank-movement-summary";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import { compareBankTransactionsByRecency } from "../bank-transactions/bank-transaction-order";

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

export function getBankStatement(
  transactions: readonly BankTransaction[],
  today: Date,
  requestedMonth?: string,
) {
  const todayKey = getLocalDateKey(today);
  const currentMonth = todayKey.slice(0, 7);
  const earliestMonth = transactions.reduce((earliest, { movementDate }) => {
    const movementMonth = movementDate.slice(0, 7);
    return movementMonth < earliest ? movementMonth : earliest;
  }, currentMonth);

  let month = currentMonth;
  if (requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)) {
    if (requestedMonth < earliestMonth) month = earliestMonth;
    else if (requestedMonth <= currentMonth) month = requestedMonth;
  }

  const firstDate = `${month}-01`;
  const reportingDate = month === currentMonth ? todayKey : getMonthEnd(month);
  const summary = summarizeBankMovements(
    transactions,
    firstDate,
    reportingDate,
  );

  return {
    ...summary,
    movements: summary.movements.sort(compareBankTransactionsByRecency),
    month,
    firstDate,
    reportingDate,
    previousMonth: month > earliestMonth ? shiftMonth(month, -1) : undefined,
    nextMonth: month < currentMonth ? shiftMonth(month, 1) : undefined,
  };
}
