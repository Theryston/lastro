import type { BankTransaction } from "./bank-transaction";

export function compareBankTransactionsByRecency(
  first: BankTransaction,
  second: BankTransaction,
) {
  return (
    second.movementDate.localeCompare(first.movementDate) ||
    second.registrationOrder - first.registrationOrder
  );
}

export function getRecentBankTransactions(
  transactions: readonly BankTransaction[],
) {
  return [...transactions].sort(compareBankTransactionsByRecency).slice(0, 3);
}
