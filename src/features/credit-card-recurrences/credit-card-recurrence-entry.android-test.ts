import { formatLocalDateInput } from "../../shared/finance/local-date";
import { reviewCreditCardRecurrence } from "./credit-card-recurrence-entry";

export function testCreditCardRecurrenceFirstChargeDate() {
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 7_000,
    closingDay: 25,
    dueDay: 5,
    registrationOrder: 1,
  };
  const cards = [card, { ...card, id: "other-card", closingDay: 10 }];
  const today = "2028-02-05";

  for (const [cardId, date, accepted] of [
    [card.id, "2028-01-24", false],
    [card.id, "2028-01-25", true],
    [card.id, "2028-01-26", true],
    [card.id, "2028-02-05", true],
    [card.id, "2028-02-26", true],
    ["other-card", "2028-01-25", true],
  ] as const) {
    const result = reviewCreditCardRecurrence(
      {
        cardId,
        amount: "75,20",
        description: "Swimming",
        category: "",
        frequency: "monthly",
        date: formatLocalDateInput(date),
      },
      cards,
      today,
    );
    if (
      (result.recurrence?.firstScheduledDate === date) !== accepted ||
      (!accepted && !result.errors?.date)
    ) {
      throw new Error(`Unexpected first charge date ${date} on ${cardId}.`);
    }
  }
}
