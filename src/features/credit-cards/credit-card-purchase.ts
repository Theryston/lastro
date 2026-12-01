import type { ExpenseCategory } from "../../shared/finance/expense-category";

export type CreditCardRecurrenceChargeLink = {
  recurrenceId: string;
  scheduledDate: string;
};

type CreditCardPurchaseDetails = {
  id: string;
  cardId: string;
  amountInCents: number;
  description: string;
  category: ExpenseCategory;
  purchaseDate: string;
};

export type CreditCardPurchase = CreditCardPurchaseDetails & {
  recurrenceCharge?: CreditCardRecurrenceChargeLink;
  recurrenceOutcome?: never;
};

export type CreditCardPurchaseRecord =
  | CreditCardPurchase
  | (CreditCardPurchaseDetails & {
      recurrenceCharge: CreditCardRecurrenceChargeLink;
      recurrenceOutcome: "skipped" | "removed";
    });

export type CreditCardPurchaseInput = Omit<CreditCardPurchaseDetails, "id">;

export function getPostedCreditCardPurchases(
  records: readonly CreditCardPurchaseRecord[],
) {
  return records.filter(
    (record): record is CreditCardPurchase =>
      record.recurrenceOutcome === undefined,
  );
}

export function getCreditCardRecurrencePurchaseId({
  recurrenceId,
  scheduledDate,
}: CreditCardRecurrenceChargeLink) {
  return `credit-card-recurrence:${recurrenceId}:${scheduledDate}`;
}
