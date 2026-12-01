import { getLocalDateKey } from "../../shared/finance/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useCreditCardRecurrences } from "../credit-card-recurrences/use-credit-card-recurrences";
import { getCreditCardName } from "./credit-card";
import { getCreditCardStatement } from "./credit-card-statement";
import { useCreditCardPurchaseRecords } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

export const creditCardStatementMessages = {
  loading: "Loading statement…",
  failed: "Could not load the statement.",
  missing: "This credit card could not be found.",
};

export function useCreditCardStatement(cardId: string, month?: string) {
  const today = useLocalToday();
  const cards = useCreditCards();
  const purchases = useCreditCardPurchaseRecords();
  const recurrences = useCreditCardRecurrences();

  if (cards.status !== "ready") return { status: cards.status, today };
  const card = cards.cards.find(({ id }) => id === cardId);
  if (!card) return { status: "missing", today } as const;
  if (purchases.status !== "ready") return { status: purchases.status, today };
  if (recurrences.status !== "ready")
    return { status: recurrences.status, today };

  return {
    status: "ready",
    today,
    cardName: getCreditCardName(card, cards.cards),
    recurrences: recurrences.recurrences,
    statement: getCreditCardStatement(
      card,
      getLocalDateKey(today),
      purchases.records,
      month,
      recurrences.recurrences,
    ),
  } as const;
}
