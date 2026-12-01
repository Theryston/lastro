import {
  formatLocalDateInput,
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { getBankAccountCollection } from "../bank-accounts/bank-account-collection";
import type {
  BankTransaction,
  StatementPaymentLink,
} from "../bank-transactions/bank-transaction";
import {
  getBankTransactionCollection,
  insertStatementPaymentDebit,
} from "../bank-transactions/bank-transaction-collection";
import { getCreditCardCollection } from "./credit-card-collection";
import {
  getCreditCardPurchaseCollection,
  preloadCreditCardPurchases,
} from "./credit-card-purchase-collection";
import type { CreditCardPurchaseRecord } from "./credit-card-purchase";
import {
  getCreditCardStatement,
  type CreditCardStatementPayment,
} from "./credit-card-statement";
import type { CreditCard } from "./credit-card";

export type CreditCardStatementPaymentInput = StatementPaymentLink & {
  id: string;
  accountId: string;
  movementDate: string;
  amountInCents: number;
};

export function getCreditCardStatementPayments(
  transactions: readonly BankTransaction[],
) {
  return transactions.filter(
    (transaction): transaction is CreditCardStatementPayment =>
      transaction.statementPayment !== undefined,
  );
}

export async function getCreditCardStatementPaymentStorage() {
  const [accounts, cards, purchases, transactions] = await Promise.all([
    getBankAccountCollection(),
    getCreditCardCollection(),
    getCreditCardPurchaseCollection(),
    getBankTransactionCollection(),
  ]);
  return { accounts, cards, purchases, transactions };
}

export type CreditCardStatementPaymentStorage = Awaited<
  ReturnType<typeof getCreditCardStatementPaymentStorage>
>;

export class StatementPaymentInputError extends Error {}

export function getStatementPaymentDateError(
  movementDate: string | undefined,
  firstDate: string,
  today: string,
) {
  if (!movementDate || !isLocalDateKey(movementDate)) {
    return "Enter a valid payment date (DD/MM/YYYY).";
  }
  if (movementDate < firstDate) {
    return `Enter a payment date on or after ${formatLocalDateInput(firstDate)}.`;
  }
  if (movementDate > today) {
    return `Enter a payment date on or before ${formatLocalDateInput(today)}.`;
  }
}

export function getRemainingBalanceAfterPayment(
  card: CreditCard,
  today: string,
  purchases: readonly CreditCardPurchaseRecord[],
  payments: readonly CreditCardStatementPayment[],
  { cardId, statementMonth, ...payment }: CreditCardStatementPaymentInput,
) {
  return getCreditCardStatement(
    card,
    today,
    purchases,
    statementMonth,
    [],
    [
      ...payments,
      {
        ...payment,
        direction: "debit",
        description: "Statement payment",
        registrationOrder: Number.MAX_SAFE_INTEGER,
        statementPayment: { cardId, statementMonth },
      },
    ],
  ).remainingBalanceInCents;
}

export async function saveCreditCardStatementPayment(
  {
    accounts,
    cards,
    purchases,
    transactions,
  }: CreditCardStatementPaymentStorage,
  {
    id,
    cardId,
    statementMonth,
    accountId,
    movementDate,
    amountInCents,
  }: CreditCardStatementPaymentInput,
  today = getLocalDateKey(),
) {
  await Promise.all([
    accounts.preload(),
    cards.preload(),
    preloadCreditCardPurchases(purchases),
  ]);
  await insertStatementPaymentDebit(
    transactions,
    id,
    {
      direction: "debit",
      description: "Statement payment",
      statementPayment: { cardId, statementMonth },
      accountId,
      amountInCents,
      movementDate,
    },
    () => {
      if (!isLocalDateKey(today)) {
        throw new StatementPaymentInputError(
          "Could not determine today's date.",
        );
      }
      if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
        throw new StatementPaymentInputError(
          "Enter an amount greater than zero.",
        );
      }
      if (!accounts.has(accountId)) {
        throw new StatementPaymentInputError(
          "Select the bank account you paid from.",
        );
      }
      const card = cards.get(cardId);
      if (!card) {
        throw new StatementPaymentInputError(
          "This credit card could not be found.",
        );
      }
      const payments = getCreditCardStatementPayments(transactions.toArray);
      const statement = getCreditCardStatement(
        card,
        today,
        purchases.toArray,
        statementMonth,
        [],
        payments,
      );
      if (statement.month !== statementMonth) {
        throw new StatementPaymentInputError(
          "This statement could not be found.",
        );
      }
      const dateError = getStatementPaymentDateError(
        movementDate,
        statement.firstDate,
        today,
      );
      if (dateError) throw new StatementPaymentInputError(dateError);

      const statementOnPaymentDate =
        movementDate === today
          ? statement
          : getCreditCardStatement(
              card,
              movementDate,
              purchases.toArray,
              statementMonth,
              [],
              payments,
            );
      if (
        statementOnPaymentDate.month !== statementMonth ||
        BigInt(amountInCents) > statementOnPaymentDate.remainingBalanceInCents
      ) {
        throw new StatementPaymentInputError(
          "Enter an amount up to the remaining balance on the payment date.",
        );
      }
    },
  );
}
