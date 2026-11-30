import {
  getSignedAmountInCents,
  type BankTransaction,
} from "../bank-transactions/bank-transaction";

export const bankAccountTypeLabels = {
  checking: "Checking account",
  savings: "Savings account",
  payment: "Payment account",
} as const;

export type BankAccountType = keyof typeof bankAccountTypeLabels;

export const bankAccountTypes = Object.keys(
  bankAccountTypeLabels,
) as readonly BankAccountType[];

export type BankAccount = {
  id: string;
  name: string;
  type: BankAccountType;
  registrationOrder: number;
};

const balanceFormat = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function getAccountBalance(
  account: BankAccount,
  transactions: readonly BankTransaction[],
) {
  return transactions.reduce(
    (balance, transaction) =>
      transaction.accountId === account.id
        ? balance + getSignedAmountInCents(transaction)
        : balance,
    0,
  );
}

export function getTotalAccountBalance(
  accounts: readonly BankAccount[],
  transactions: readonly BankTransaction[],
) {
  const accountIds = new Set(accounts.map(({ id }) => id));
  return transactions.reduce(
    (balance, transaction) =>
      accountIds.has(transaction.accountId)
        ? balance + getSignedAmountInCents(transaction)
        : balance,
    0,
  );
}

export function formatAccountBalance(balanceInCents: number) {
  return balanceFormat.format(balanceInCents / 100);
}

export function getBankAccountName(
  account: BankAccount,
  accounts: readonly BankAccount[],
) {
  const sharesName = accounts.some(
    (other) => other.id !== account.id && other.name === account.name,
  );
  if (!sharesName) return account.name;

  const sharesNameAndType = accounts.some(
    (other) =>
      other.id !== account.id &&
      other.name === account.name &&
      other.type === account.type,
  );
  const type = bankAccountTypeLabels[account.type];
  return sharesNameAndType
    ? `${account.name} (${type} ${account.registrationOrder})`
    : `${account.name} (${type})`;
}
