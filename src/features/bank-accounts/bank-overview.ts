import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  getBankTransactionsForAccounts,
  summarizeBankMovements,
} from "../bank-transactions/bank-movement-summary";
import {
  getSignedAmountInCents,
  type BankTransaction,
} from "../bank-transactions/bank-transaction";
import type { BankAccount } from "./bank-account";

export type DailyBalance = { date: string; balanceInCents: bigint };

export function getBankOverview(
  accounts: readonly BankAccount[],
  transactions: readonly BankTransaction[],
  today: Date,
) {
  const todayKey = getLocalDateKey(today);
  const month = todayKey.slice(0, 7);
  const scopedTransactions = getBankTransactionsForAccounts(
    accounts,
    transactions,
  ).filter(({ movementDate }) => movementDate <= todayKey);
  const {
    openingBalanceInCents,
    balanceInCents,
    inflowsInCents,
    outflowsInCents,
    movements,
  } = summarizeBankMovements(scopedTransactions, `${month}-01`, todayKey);

  const accountBalances = new Map<string, bigint>();
  for (const transaction of scopedTransactions) {
    const { accountId } = transaction;
    accountBalances.set(
      accountId,
      (accountBalances.get(accountId) ?? 0n) +
        BigInt(getSignedAmountInCents(transaction)),
    );
  }

  const dailyMovements = new Map<string, bigint>();
  for (const transaction of movements) {
    const { movementDate } = transaction;
    dailyMovements.set(
      movementDate,
      (dailyMovements.get(movementDate) ?? 0n) +
        BigInt(getSignedAmountInCents(transaction)),
    );
  }

  let balance = openingBalanceInCents;
  const dailyBalances: DailyBalance[] = [];
  for (let day = 1; day <= today.getDate(); day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    balance += dailyMovements.get(date) ?? 0n;
    dailyBalances.push({ date, balanceInCents: balance });
  }

  return {
    accountBalances,
    balanceInCents,
    inflowsInCents,
    outflowsInCents,
    dailyBalances,
  };
}
