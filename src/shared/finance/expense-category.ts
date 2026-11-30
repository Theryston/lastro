const expenseCategoryLabels = {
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

export type ExpenseCategory = keyof typeof expenseCategoryLabels;

const expenseCategories = Object.keys(
  expenseCategoryLabels,
) as ExpenseCategory[];

export function getExpenseCategoryLabel(category: ExpenseCategory) {
  return expenseCategoryLabels[category];
}

export function isExpenseCategory(
  category: string,
): category is ExpenseCategory {
  return expenseCategories.some(
    (expenseCategory) => expenseCategory === category,
  );
}

export const expenseCategoryOptions = expenseCategories.map((category) => ({
  value: category,
  label: getExpenseCategoryLabel(category),
}));
