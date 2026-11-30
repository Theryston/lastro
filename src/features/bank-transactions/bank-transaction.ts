const bankExpenseCategoryLabels = {
  groceries: "Groceries",
  housing: "Housing",
  "internet-and-phone": "Internet and phone",
  subscriptions: "Subscriptions",
  health: "Health",
  "physical-activity": "Physical activity",
  insurance: "Insurance",
  transport: "Transport",
  other: "Other",
} as const;

type BankExpenseCategory = keyof typeof bankExpenseCategoryLabels;

export const bankExpenseCategories = Object.keys(
  bankExpenseCategoryLabels,
) as readonly BankExpenseCategory[];

export type BankTransactionDirection = "credit" | "debit";

export type BankTransactionKind =
  | { direction: "credit"; category: "transfers" }
  | { direction: "debit"; category: BankExpenseCategory };

export type BankTransactionInput = BankTransactionKind & {
  accountId: string;
  amountInCents: number;
  description: string;
  movementDate: string;
};

export type BankTransaction = BankTransactionInput & {
  id: string;
  registrationOrder: number;
};

export function isBankExpenseCategory(
  category: string,
): category is BankExpenseCategory {
  return bankExpenseCategories.some(
    (expenseCategory) => expenseCategory === category,
  );
}

export function getTransactionTypeLabel(direction: BankTransactionDirection) {
  return direction === "credit" ? "Received transfer" : "One-off expense";
}

export function getTransactionCategoryLabel(
  category: BankTransaction["category"],
) {
  return category === "transfers"
    ? "Transfers"
    : bankExpenseCategoryLabels[category];
}

export function getSignedAmountInCents(
  transaction: Pick<BankTransaction, "direction" | "amountInCents">,
) {
  return transaction.direction === "credit"
    ? transaction.amountInCents
    : -transaction.amountInCents;
}
