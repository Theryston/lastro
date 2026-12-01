import {
  getExpenseCategoryLabel,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";

export type BankTransactionDirection = "credit" | "debit";

export type BankTransactionKind =
  | { direction: "credit"; category: "transfers" }
  | { direction: "debit"; category: ExpenseCategory };

type BankMovementInput = {
  accountId: string;
  amountInCents: number;
  description: string;
  movementDate: string;
};

export type BankTransactionInput = BankMovementInput & BankTransactionKind;

export type BankRecurrenceChargeLink = {
  recurrenceId: string;
  scheduledDate: string;
};

export type StatementPaymentLink = {
  cardId: string;
  statementMonth: string;
};

export type StatementPaymentDebitInput = BankMovementInput & {
  direction: "debit";
  category?: never;
  recurrenceCharge?: never;
  statementPayment: StatementPaymentLink;
};

export type StatementPaymentDebitChanges = Pick<
  StatementPaymentDebitInput,
  "accountId" | "movementDate" | "amountInCents"
>;

export type OrdinaryBankTransactionRecord = BankTransactionInput & {
  statementPayment?: never;
} & (
    | { recurrenceCharge?: undefined }
    | { direction: "debit"; recurrenceCharge: BankRecurrenceChargeLink }
  );

export type BankTransactionRecord =
  OrdinaryBankTransactionRecord | StatementPaymentDebitInput;

export type BankTransaction = BankTransactionRecord & {
  id: string;
  registrationOrder: number;
};

export type StatementPaymentDebit = BankTransaction &
  StatementPaymentDebitInput;

export function getTransactionTypeLabel(direction: BankTransactionDirection) {
  return direction === "credit" ? "Received transfer" : "One-off expense";
}

export function getTransactionCategoryLabel(
  category: BankTransactionInput["category"],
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
