import { getLocalDateKey } from "../../shared/finance/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { useCreditCardRecurrences } from "../credit-card-recurrences/use-credit-card-recurrences";
import { getCreditCardName } from "./credit-card";
import { getCreditCardStatementPayments } from "./credit-card-statement-payment";
import { getCreditCardStatement } from "./credit-card-statement";
import {
  getPendingStatementPayment,
  usePendingStatementPayments,
} from "./pending-statement-payment-collection";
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
  const bankTransactions = useBankTransactions();
  const pending = usePendingStatementPayments();

  if (cards.status !== "ready") return { status: cards.status, today };
  const card = cards.cards.find(({ id }) => id === cardId);
  if (!card) return { status: "missing", today } as const;
  if (purchases.status !== "ready") return { status: purchases.status, today };
  if (recurrences.status !== "ready")
    return { status: recurrences.status, today };
  if (bankTransactions.status !== "ready")
    return { status: bankTransactions.status, today };
  if (pending.status !== "ready") return { status: pending.status, today };

  const payments = getCreditCardStatementPayments(
    bankTransactions.transactions,
  );
  const statement = getCreditCardStatement(
    card,
    getLocalDateKey(today),
    purchases.records,
    month,
    recurrences.recurrences,
    payments,
    pending.items
      .filter((attempt) => attempt.cardId === cardId)
      .map(({ statementMonth }) => statementMonth),
  );
  return {
    status: "ready",
    today,
    card,
    cardName: getCreditCardName(card, cards.cards),
    purchaseRecords: purchases.records,
    recurrences: recurrences.recurrences,
    bankTransactions: bankTransactions.transactions,
    payments,
    statement,
    pendingPayment: getPendingStatementPayment(pending.items, {
      cardId,
      statementMonth: statement.month,
    }),
  } as const;
}
