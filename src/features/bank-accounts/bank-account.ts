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

export function formatAccountBalance(balanceInCents: number | bigint) {
  const cents = BigInt(balanceInCents);
  const isNegative = cents < 0n;
  const magnitude = isNegative ? -cents : cents;
  const whole = (magnitude / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fraction = (magnitude % 100n).toString().padStart(2, "0");
  return `${isNegative ? "-" : ""}R$\u00a0${whole},${fraction}`;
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
