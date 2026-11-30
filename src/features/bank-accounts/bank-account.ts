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
