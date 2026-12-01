import type { ExpenseCategory } from "../../shared/finance/expense-category";
import type { CategoryId } from "../categories/category";

export type BankTransactionDirection = "credit" | "debit";

type BankMovementInput = {
  accountId: string;
  amountInCents: number;
  description: string;
  movementDate: string;
};

export type BankTransactionInput = BankMovementInput & {
  direction: BankTransactionDirection;
  category?: CategoryId;
};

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
    | {
        direction: "debit";
        recurrenceCharge: BankRecurrenceChargeLink;
        category: ExpenseCategory;
      }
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

export function getSignedAmountInCents(
  transaction: Pick<BankTransaction, "direction" | "amountInCents">,
) {
  return transaction.direction === "credit"
    ? transaction.amountInCents
    : -transaction.amountInCents;
}
