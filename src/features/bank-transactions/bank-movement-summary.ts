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
  let openingBalanceInCents = 0n;
  let inflowsInCents = 0n;
  let outflowsInCents = 0n;
  const movements: BankTransaction[] = [];

  for (const transaction of transactions) {
    if (transaction.movementDate > reportingDate) continue;

    if (transaction.movementDate < firstDate) {
      openingBalanceInCents += BigInt(getSignedAmountInCents(transaction));
      continue;
    }

    movements.push(transaction);
    if (transaction.direction === "credit") {
      inflowsInCents += BigInt(transaction.amountInCents);
    } else {
      outflowsInCents += BigInt(transaction.amountInCents);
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
