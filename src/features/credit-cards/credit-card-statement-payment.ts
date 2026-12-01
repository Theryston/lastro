import {
  formatLocalDateInput,
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { getBankAccountCollection } from "../bank-accounts/bank-account-collection";
import type {
  BankTransaction,
  StatementPaymentDebitChanges,
  StatementPaymentLink,
} from "../bank-transactions/bank-transaction";
import {
  deleteStatementPaymentDebit,
  getBankTransactionCollection,
  insertStatementPaymentDebit,
  updateStatementPaymentDebit,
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

export type CreditCardStatementPaymentInput = StatementPaymentLink &
  StatementPaymentDebitChanges & { id: string };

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

async function preloadStatementPaymentContext({
  accounts,
  cards,
  purchases,
}: CreditCardStatementPaymentStorage) {
  await Promise.all([
    accounts.preload(),
    cards.preload(),
    preloadCreditCardPurchases(purchases),
  ]);
}

function validateStatementPayment(
  {
    accounts,
    cards,
    purchases,
    transactions,
  }: CreditCardStatementPaymentStorage,
  { cardId, statementMonth }: StatementPaymentLink,
  { accountId, movementDate, amountInCents }: StatementPaymentDebitChanges,
  today: string,
) {
  if (!isLocalDateKey(today)) {
    throw new StatementPaymentInputError("Could not determine today's date.");
  }
  if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
    throw new StatementPaymentInputError("Enter an amount greater than zero.");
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
    throw new StatementPaymentInputError("This statement could not be found.");
  }
  const dateError = getStatementPaymentDateError(
    movementDate,
    statement.firstDate,
    today,
  );
  if (dateError) throw new StatementPaymentInputError(dateError);
}

export async function saveCreditCardStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  { id, cardId, statementMonth, ...changes }: CreditCardStatementPaymentInput,
  today = getLocalDateKey(),
) {
  await preloadStatementPaymentContext(storage);
  const statementPayment = { cardId, statementMonth };
  await insertStatementPaymentDebit(
    storage.transactions,
    id,
    {
      ...changes,
      direction: "debit",
      description: "Statement payment",
      statementPayment,
    },
    () => validateStatementPayment(storage, statementPayment, changes, today),
  );
}

export async function updateCreditCardStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  id: string,
  changes: StatementPaymentDebitChanges,
  today = getLocalDateKey(),
) {
  await preloadStatementPaymentContext(storage);
  const updated = await updateStatementPaymentDebit(
    storage.transactions,
    id,
    changes,
    ({ statementPayment }) => {
      validateStatementPayment(storage, statementPayment, changes, today);
    },
  );
  if (!updated) {
    throw new StatementPaymentInputError("This payment could not be found.");
  }
}

export function deleteCreditCardStatementPayment(
  { transactions }: Pick<CreditCardStatementPaymentStorage, "transactions">,
  id: string,
) {
  return deleteStatementPaymentDebit(transactions, id);
}
