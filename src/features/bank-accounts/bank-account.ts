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

export function getAccountBalance(_account: BankAccount) {
  return 0;
}

export function getTotalAccountBalance(accounts: readonly BankAccount[]) {
  return accounts.reduce(
    (total, account) => total + getAccountBalance(account),
    0,
  );
}

export function formatAccountBalance(balanceInCents: number) {
  return balanceFormat.format(balanceInCents / 100);
}
