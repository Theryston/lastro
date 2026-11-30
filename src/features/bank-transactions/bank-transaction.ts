export type BankTransaction = {
  id: string;
  direction: "credit" | "debit";
  accountId: string;
  amountInCents: number;
  description: string;
  category: "transfers";
  movementDate: string;
  registrationOrder: number;
};

export type BankTransactionInput = Omit<
  BankTransaction,
  "id" | "registrationOrder"
>;

export function getTransactionTypeLabel(
  direction: BankTransaction["direction"],
) {
  return direction === "credit" ? "Received transfer" : "One-off expense";
}

export function getTransactionCategoryLabel(
  category: BankTransaction["category"],
) {
  return { transfers: "Transfers" }[category];
}

export function getSignedAmountInCents(
  transaction: Pick<BankTransaction, "direction" | "amountInCents">,
) {
  return transaction.direction === "credit"
    ? transaction.amountInCents
    : -transaction.amountInCents;
}
