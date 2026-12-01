import { getLocalDateKey } from "../../shared/finance/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getCreditCardName } from "../credit-cards/credit-card";
import { useCreditCardPurchaseRecords } from "../credit-cards/use-credit-card-purchases";
import { useCreditCards } from "../credit-cards/use-credit-cards";
import { useCreditCardRecurrences } from "./use-credit-card-recurrences";

export function useCreditCardRecurrenceDetail(recurrenceId: string) {
  const today = getLocalDateKey(useLocalToday());
  const schedules = useCreditCardRecurrences();
  const purchases = useCreditCardPurchaseRecords();
  const cards = useCreditCards();

  if (
    schedules.status === "failed" ||
    purchases.status === "failed" ||
    cards.status === "failed"
  ) {
    return {
      status: "unavailable",
      message: "Could not load this recurrence.",
    } as const;
  }
  if (
    schedules.status !== "ready" ||
    purchases.status !== "ready" ||
    cards.status !== "ready"
  ) {
    return { status: "unavailable", message: "Loading recurrence…" } as const;
  }

  const recurrence = schedules.recurrences.find(
    ({ id }) => id === recurrenceId,
  );
  const card = cards.cards.find(({ id }) => id === recurrence?.cardId);
  if (!recurrence || !card) {
    return {
      status: "unavailable",
      message: "This recurrence could not be found.",
    } as const;
  }

  return {
    status: "ready",
    recurrence,
    today,
    card,
    cardName: getCreditCardName(card, cards.cards),
    records: purchases.records,
  } as const;
}
