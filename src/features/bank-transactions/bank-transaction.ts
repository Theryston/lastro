import {
  getExpenseCategoryLabel,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";

export type BankTransactionDirection = "credit" | "debit";

export type BankTransactionKind =
  | { direction: "credit"; category: "transfers" }
  | { direction: "debit"; category: ExpenseCategory };

export type BankTransactionInput = BankTransactionKind & {
  accountId: string;
  amountInCents: number;
  description: string;
  movementDate: string;
};

export type BankRecurrenceChargeLink = {
  recurrenceId: string;
  scheduledDate: string;
};

export type BankTransactionRecord = BankTransactionInput &
  (
    | { recurrenceCharge?: undefined }
    | { direction: "debit"; recurrenceCharge: BankRecurrenceChargeLink }
  );

export type BankTransaction = BankTransactionRecord & {
  id: string;
  registrationOrder: number;
};

export function getTransactionTypeLabel(direction: BankTransactionDirection) {
  return direction === "credit" ? "Received transfer" : "One-off expense";
}

export function getTransactionCategoryLabel(
  category: BankTransaction["category"],
) {
  return category === "transfers"
    ? "Transfers"
    : getExpenseCategoryLabel(category);
}

export function getSignedAmountInCents(
  transaction: Pick<BankTransaction, "direction" | "amountInCents">,
) {
  return transaction.direction === "credit"
    ? transaction.amountInCents
    : -transaction.amountInCents;
}
