import type { ExpenseCategory } from "../../shared/finance/expense-category";

export type CreditCardPurchase = {
  id: string;
  cardId: string;
  amountInCents: number;
  description: string;
  category: ExpenseCategory;
  purchaseDate: string;
};

export type CreditCardPurchaseInput = Omit<CreditCardPurchase, "id">;
