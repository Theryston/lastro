import { getLocalDateKey } from "../../shared/finance/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getCreditCardName } from "./credit-card";
import { getCreditCardStatement } from "./credit-card-statement";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

export const creditCardStatementMessages = {
  loading: "Loading statement…",
  failed: "Could not load the statement.",
  missing: "This credit card could not be found.",
};

export function useCreditCardStatement(cardId: string, month?: string) {
  const today = useLocalToday();
  const cards = useCreditCards();
  const purchases = useCreditCardPurchases();

  if (cards.status !== "ready") return { status: cards.status, today };
  const card = cards.cards.find(({ id }) => id === cardId);
  if (!card) return { status: "missing", today } as const;
  if (purchases.status !== "ready") return { status: purchases.status, today };

  return {
    status: "ready",
    today,
    cardName: getCreditCardName(card, cards.cards),
    statement: getCreditCardStatement(
      card,
      getLocalDateKey(today),
      purchases.purchases,
      month,
    ),
  } as const;
}
