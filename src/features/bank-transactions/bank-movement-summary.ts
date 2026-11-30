import type { BankAccount } from "../bank-accounts/bank-account";
import {
  getSignedAmountInCents,
  type BankTransaction,
} from "./bank-transaction";

export function getBankTransactionsForAccounts(
  accounts: readonly BankAccount[],
  transactions: readonly BankTransaction[],
) {
  const accountIds = new Set(accounts.map(({ id }) => id));
  return transactions.filter(({ accountId }) => accountIds.has(accountId));
}

export function summarizeBankMovements(
  transactions: readonly BankTransaction[],
  firstDate: string,
  reportingDate: string,
) {
  let openingBalanceInCents = 0;
  let inflowsInCents = 0;
  let outflowsInCents = 0;
  const movements: BankTransaction[] = [];

  for (const transaction of transactions) {
    if (transaction.movementDate > reportingDate) continue;

    if (transaction.movementDate < firstDate) {
      openingBalanceInCents += getSignedAmountInCents(transaction);
      continue;
    }

    movements.push(transaction);
    if (transaction.direction === "credit") {
      inflowsInCents += transaction.amountInCents;
    } else {
      outflowsInCents += transaction.amountInCents;
    }
  }

  return {
    openingBalanceInCents,
    balanceInCents: openingBalanceInCents + inflowsInCents - outflowsInCents,
    inflowsInCents,
    outflowsInCents,
    movements,
  };
}
