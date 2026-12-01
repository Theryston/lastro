import type { CreditCardPurchase } from "./credit-card-purchase";
import type { CreditCardStatementPayment } from "./credit-card-statement";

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
  payments: readonly CreditCardStatementPayment[] = [],
  through?: string,
) {
  const availableByCard = new Map(
    cards.map((card) => [card.id, BigInt(card.limitInCents)]),
  );

  for (const purchase of purchases) {
    if (through && purchase.purchaseDate > through) continue;
    const available = availableByCard.get(purchase.cardId);
    if (available !== undefined) {
      availableByCard.set(
        purchase.cardId,
        available - BigInt(purchase.amountInCents),
      );
    }
  }

  for (const { statementPayment, amountInCents, movementDate } of payments) {
    if (through && movementDate > through) continue;
    const available = availableByCard.get(statementPayment.cardId);
    if (available !== undefined) {
      availableByCard.set(
        statementPayment.cardId,
        available + BigInt(amountInCents),
      );
    }
  }

  return availableByCard;
}

export function getUnusedCreditInCents(
  card: CreditCard,
  availableInCents: bigint,
) {
  const surplus = availableInCents - BigInt(card.limitInCents);
  return surplus > 0n ? surplus : 0n;
}

export function getCreditCardNames(cards: readonly CreditCard[]) {
  const nameCounts = new Map<string, number>();
  for (const { name } of cards) {
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  const usedNames = new Set(nameCounts.keys());
  const positions = new Map<string, number>();
  const namesByCard = new Map<string, string>();
  for (const { id, name } of cards) {
    const count = nameCounts.get(name) ?? 1;
    if (count === 1) {
      namesByCard.set(id, name);
      continue;
    }

    const position = (positions.get(name) ?? 0) + 1;
    positions.set(name, position);
    let label = `${name} (Card ${position})`;
    // Start above the usual positions so other cards can keep those labels.
    let fallbackPosition = count + 1;
    while (usedNames.has(label)) {
      label = `${name} (Card ${fallbackPosition})`;
      fallbackPosition += 1;
    }
    usedNames.add(label);
    namesByCard.set(id, label);
  }
  return namesByCard;
}

export function getCreditCardName(
  card: CreditCard,
  cards: readonly CreditCard[],
) {
  return getCreditCardNames(cards).get(card.id) ?? card.name;
}

export { formatBrlAmount as formatCreditCardAmount } from "../../shared/finance/format-brl-amount";
