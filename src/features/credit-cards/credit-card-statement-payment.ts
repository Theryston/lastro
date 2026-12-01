import {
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
import {
  getCreditCardStatement,
  type CreditCardStatementPayment,
} from "./credit-card-statement";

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
      if (!isLocalDateKey(today) || movementDate !== today) {
        throw new StatementPaymentInputError("Enter today's payment date.");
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
      const statement = getCreditCardStatement(
        card,
        today,
        purchases.toArray,
        statementMonth,
        [],
        getCreditCardStatementPayments(transactions.toArray),
      );
      if (statement.month !== statementMonth) {
        throw new StatementPaymentInputError(
          "This statement could not be found.",
        );
      }
      if (BigInt(amountInCents) > statement.remainingBalanceInCents) {
        throw new StatementPaymentInputError(
          "Enter an amount up to the remaining balance.",
        );
      }
    },
  );
}
