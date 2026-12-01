import type { CategoryId } from "../categories/category";

export type CreditCardRecurrenceChargeLink = {
  recurrenceId: string;
  scheduledDate: string;
};

type CreditCardPurchaseDetails = {
  id: string;
  cardId: string;
  amountInCents: number;
  description: string;
  purchaseDate: string;
  category?: CategoryId;
};

export type OneOffCreditCardPurchase = CreditCardPurchaseDetails & {
  recurrenceCharge?: never;
  recurrenceOutcome?: never;
};

type RecurringCreditCardPurchaseDetails = CreditCardPurchaseDetails & {
  recurrenceCharge: CreditCardRecurrenceChargeLink;
};

export type RecurringCreditCardPurchase = RecurringCreditCardPurchaseDetails & {
  recurrenceOutcome?: never;
};

export type CreditCardPurchase =
  OneOffCreditCardPurchase | RecurringCreditCardPurchase;

export type CreditCardPurchaseRecord =
  | CreditCardPurchase
  | (RecurringCreditCardPurchaseDetails & {
      recurrenceOutcome: "skipped" | "removed";
    });

export type CreditCardPurchaseInput = Omit<
  OneOffCreditCardPurchase,
  "id" | "recurrenceCharge" | "recurrenceOutcome"
>;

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
