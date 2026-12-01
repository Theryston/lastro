import type {
  BankRecurrence,
  BankRecurrenceSkip,
} from "../bank-recurrences/bank-recurrence";
import { getMonthlyFixedCosts as getMonthlyBankFixedCosts } from "../bank-recurrences/monthly-fixed-costs";
import type { BankTransaction } from "../bank-transactions/bank-transaction";
import {
  getCreditCardRecurrenceCharges,
  type CreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence";
import type { CreditCardPurchaseRecord } from "../credit-cards/credit-card-purchase";

type MonthlyFixedCostsInput = {
  today: Date;
  requestedMonth?: string;
  bank: {
    recurrences: readonly BankRecurrence[];
    transactions: readonly BankTransaction[];
    skips?: readonly BankRecurrenceSkip[];
  };
  creditCard: {
    recurrences: readonly CreditCardRecurrence[];
    records: readonly CreditCardPurchaseRecord[];
  };
};

export function getMonthlyFixedCosts({
  today,
  requestedMonth,
  bank,
  creditCard,
}: MonthlyFixedCostsInput) {
  const {
    charges: bankCharges,
    endedRecurrences: endedBankRecurrences,
    chargeCount: bankChargeCount,
    totalInCents: bankTotal,
    ...month
  } = getMonthlyBankFixedCosts(
    bank.recurrences,
    bank.transactions,
    today,
    requestedMonth,
    bank.skips,
  );
  const cardCharges = getCreditCardRecurrenceCharges(creditCard.recurrences, {
    from: month.firstDate,
    through: month.lastDate,
    records: creditCard.records,
  }).filter(({ status }) => status === "expected" || status === "posted");
  const cardTotal = cardCharges.reduce(
    (total, { amountInCents }) => total + BigInt(amountInCents),
    0n,
  );

  const endedRecurrences = [
    ...endedBankRecurrences.map((recurrence) => ({
      method: "bank" as const,
      recurrence,
    })),
    ...creditCard.recurrences.flatMap((recurrence) => {
      const { endedOn } = recurrence;
      return endedOn
        ? [
            {
              method: "creditCard" as const,
              recurrence: { ...recurrence, endedOn },
            },
          ]
        : [];
    }),
  ].sort(
    (first, second) =>
      second.recurrence.endedOn.localeCompare(first.recurrence.endedOn) ||
      first.recurrence.id.localeCompare(second.recurrence.id),
  );

  return {
    ...month,
    bank: { charges: bankCharges, totalInCents: bankTotal },
    creditCard: { charges: cardCharges, totalInCents: cardTotal },
    endedRecurrences,
    chargeCount: bankChargeCount + cardCharges.length,
    totalInCents: bankTotal + cardTotal,
  };
}
