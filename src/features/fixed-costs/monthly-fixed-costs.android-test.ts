import type { BankRecurrence } from "../bank-recurrences/bank-recurrence";
import type { CreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence";
import {
  getCreditCardRecurrencePurchaseId,
  type CreditCardPurchase,
  type CreditCardPurchaseRecord,
} from "../credit-cards/credit-card-purchase";
import { getCreditCardStatementForDate } from "../credit-cards/credit-card-statement";
import { getMonthlyFixedCosts } from "./monthly-fixed-costs";

export function testMonthlyCardAndBankFixedCosts() {
  const today = new Date(2028, 0, 28);
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 100_000,
    closingDay: 25,
    dueDay: 10,
    registrationOrder: 1,
  };
  const swimming: CreditCardRecurrence = {
    id: "swimming",
    cardId: card.id,
    description: "Swimming",
    category: "physical-activity",
    amountInCents: 1_500,
    frequency: "weekly",
    firstScheduledDate: "2028-01-21",
  };
  const membership: CreditCardRecurrence = {
    id: "membership",
    cardId: card.id,
    description: "Membership",
    category: "other",
    amountInCents: 4_500,
    frequency: "annual",
    firstScheduledDate: "2028-01-30",
  };
  const internet: BankRecurrence = {
    id: "internet",
    accountId: "checking-account",
    description: "Internet",
    category: "other",
    amountInCents: 2_500,
    frequency: "monthly",
    firstScheduledDate: "2027-12-25",
    endedOn: "2028-01-25",
  };
  const link = { recurrenceId: swimming.id, scheduledDate: "2028-01-28" };
  const purchase = {
    id: getCreditCardRecurrencePurchaseId(link),
    recurrenceCharge: link,
    purchaseDate: link.scheduledDate,
    cardId: swimming.cardId,
    description: swimming.description,
    category: swimming.category,
    amountInCents: swimming.amountInCents,
  } satisfies CreditCardPurchase;
  const endedClass: CreditCardRecurrence = {
    ...membership,
    id: "climbing",
    description: "Climbing",
    firstScheduledDate: "2028-02-20",
    endedOn: "2028-01-27",
  };

  const records: CreditCardPurchaseRecord[] = [
    purchase,
    {
      id: "one-off-swimming",
      purchaseDate: purchase.purchaseDate,
      cardId: purchase.cardId,
      description: purchase.description,
      category: purchase.category,
      amountInCents: 1_700,
    },
    exception("2028-01-21", "removed"),
    exception("2028-02-04", "skipped"),
  ];
  const input = {
    today,
    bank: { recurrences: [internet], transactions: [] },
    creditCard: { recurrences: [swimming, membership, endedClass], records },
  };
  const january = getMonthlyFixedCosts(input);

  if (
    january.month !== "2028-01" ||
    getCreditCardStatementForDate(card, purchase.purchaseDate).month !==
      "2028-02" ||
    january.creditCard.charges
      .map(({ scheduledDate, status }) => scheduledDate + "/" + status)
      .join(",") !== "2028-01-28/posted,2028-01-30/expected" ||
    january.creditCard.totalInCents !== 6_000n ||
    january.bank.totalInCents !== 2_500n ||
    january.chargeCount !== 3 ||
    january.totalInCents !== 8_500n
  ) {
    throw new Error(
      "January must count each bank and card occurrence once, even when a card charge belongs to February's statement.",
    );
  }

  const february = getMonthlyFixedCosts({
    ...input,
    requestedMonth: january.nextMonth,
  });
  if (
    february.month !== "2028-02" ||
    february.creditCard.charges
      .map(({ scheduledDate }) => scheduledDate)
      .join(",") !== "2028-02-11,2028-02-18,2028-02-25" ||
    february.bank.totalInCents !== 0n ||
    february.creditCard.totalInCents !== 4_500n ||
    february.chargeCount !== 3 ||
    february.totalInCents !== 4_500n
  ) {
    throw new Error(
      "February must show each eligible weekly card occurrence while omitting the skipped charge and the ended schedule.",
    );
  }

  const december = getMonthlyFixedCosts({
    ...input,
    requestedMonth: january.previousMonth,
  });
  if (
    december.month !== "2027-12" ||
    december.creditCard.charges.length !== 0 ||
    december.bank.charges[0]?.scheduledDate !== "2027-12-25" ||
    december.creditCard.totalInCents !== 0n ||
    december.bank.totalInCents !== 2_500n ||
    december.chargeCount !== 1 ||
    december.totalInCents !== 2_500n
  ) {
    throw new Error("December must show the bank account charge on its own.");
  }

  const november = getMonthlyFixedCosts({
    ...input,
    requestedMonth: december.previousMonth,
  });
  if (
    november.month !== "2027-11" ||
    november.creditCard.totalInCents !== 0n ||
    november.bank.totalInCents !== 0n ||
    november.chargeCount !== 0 ||
    november.totalInCents !== 0n ||
    november.endedRecurrences
      .map(({ method, recurrence }) => method + "/" + recurrence.id)
      .join(",") !== "creditCard/climbing,bank/internet"
  ) {
    throw new Error(
      "An empty month must still make ended card and bank recurrences reachable.",
    );
  }

  function exception(
    scheduledDate: string,
    recurrenceOutcome: "removed" | "skipped",
  ) {
    const recurrenceCharge = { recurrenceId: swimming.id, scheduledDate };
    return {
      ...purchase,
      id: getCreditCardRecurrencePurchaseId(recurrenceCharge),
      recurrenceCharge,
      purchaseDate: scheduledDate,
      recurrenceOutcome,
    };
  }
}
