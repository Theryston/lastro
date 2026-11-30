import type { CreditCardPurchase } from "./credit-card-purchase";

export type CreditCard = {
  id: string;
  name: string;
  limitInCents: number;
  closingDay: number;
  dueDay: number;
  registrationOrder: number;
};

export function getAvailableCreditByCard(
  cards: readonly CreditCard[],
  purchases: readonly CreditCardPurchase[],
) {
  const availableByCard = new Map(
    cards.map((card) => [card.id, BigInt(card.limitInCents)]),
  );

  for (const purchase of purchases) {
    const available = availableByCard.get(purchase.cardId);
    if (available !== undefined) {
      availableByCard.set(
        purchase.cardId,
        available - BigInt(purchase.amountInCents),
      );
    }
  }

  return availableByCard;
}

export function getCreditCardName(
  card: CreditCard,
  cards: readonly CreditCard[],
) {
  const matchingCards = cards.filter(({ name }) => name === card.name);
  const position = matchingCards.findIndex(({ id }) => id === card.id) + 1;
  return matchingCards.length > 1
    ? `${card.name} (Card ${position})`
    : card.name;
}
export { formatBrlAmount as formatCreditCardAmount } from "../../shared/finance/format-brl-amount";
