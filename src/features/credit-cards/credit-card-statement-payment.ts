import {
  formatLocalDateInput,
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import type { BankAccount } from "../bank-accounts/bank-account";
import { getBankOverview } from "../bank-accounts/bank-overview";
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
import type { CreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence";
import { getCreditCardCollection } from "./credit-card-collection";
import { getCreditCardPurchaseCollection } from "./credit-card-purchase-collection";
import type { CreditCardPurchaseRecord } from "./credit-card-purchase";
import {
  getCreditCardStatement,
  getCreditCardStatementForDate,
  getEstimatedRemainingBalanceInCents,
  type CreditCardStatementPayment,
} from "./credit-card-statement";
import {
  getPendingStatementPaymentCollection,
  getPendingStatementPaymentKey,
} from "./pending-statement-payment-collection";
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
  const [accounts, cards, purchases, transactions, pending] = await Promise.all(
    [
      getBankAccountCollection(),
      getCreditCardCollection(),
      getCreditCardPurchaseCollection(),
      getBankTransactionCollection(),
      getPendingStatementPaymentCollection(),
    ],
  );
  return { accounts, cards, purchases, transactions, pending };
}

export type CreditCardStatementPaymentStorage = Awaited<
  ReturnType<typeof getCreditCardStatementPaymentStorage>
>;

type PaymentLedgerStorage = Omit<CreditCardStatementPaymentStorage, "pending">;

export class StatementPaymentInputError extends Error {}

export function getBankBalanceAfterStatementPayment(
  accounts: readonly BankAccount[],
  transactions: readonly BankTransaction[],
  today: Date,
  payment: StatementPaymentDebitChanges,
  replacedPaymentId?: string,
) {
  const { accountBalances } = getBankOverview(
    accounts,
    replacedPaymentId
      ? transactions.filter(({ id }) => id !== replacedPaymentId)
      : transactions,
    today,
  );
  const balance = accountBalances.get(payment.accountId) ?? 0n;
  return payment.movementDate <= getLocalDateKey(today)
    ? balance - BigInt(payment.amountInCents)
    : balance;
}

export function getRecordedStatementPayment(
  transaction: BankTransaction | undefined,
  attempt: CreditCardStatementPaymentInput,
) {
  return transaction?.id === attempt.id &&
    transaction.statementPayment?.cardId === attempt.cardId &&
    transaction.statementPayment.statementMonth === attempt.statementMonth
    ? transaction
    : undefined;
}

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
  recurrences: readonly CreditCardRecurrence[] = [],
) {
  const statement = getCreditCardStatement(
    card,
    today,
    purchases,
    statementMonth,
    recurrences,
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
  );
  return getEstimatedRemainingBalanceInCents(statement);
}

async function preloadStatementPaymentContext({
  accounts,
  cards,
  purchases,
}: PaymentLedgerStorage) {
  await Promise.all([
    accounts.preload(),
    cards.preload(),
    preloadRecoverableCollection(purchases),
  ]);
}

function validateStatementPayment(
  { accounts, cards, purchases, transactions }: PaymentLedgerStorage,
  { cardId, statementMonth }: StatementPaymentLink,
  { accountId, movementDate, amountInCents }: StatementPaymentDebitChanges,
  today: string,
  retainedMonth?: string,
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
    retainedMonth ? [retainedMonth] : [],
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

async function recordCreditCardStatementPayment(
  storage: PaymentLedgerStorage,
  {
    id,
    cardId,
    statementMonth,
    accountId,
    movementDate,
    amountInCents,
  }: CreditCardStatementPaymentInput,
  today: string,
  retainedMonth?: string,
) {
  await preloadStatementPaymentContext(storage);
  const statementPayment = { cardId, statementMonth };
  const changes = { accountId, movementDate, amountInCents };
  await insertStatementPaymentDebit(
    storage.transactions,
    id,
    {
      ...changes,
      direction: "debit",
      description: "Statement payment",
      statementPayment,
    },
    () =>
      validateStatementPayment(
        storage,
        statementPayment,
        changes,
        today,
        retainedMonth,
      ),
  );
}

export function saveCreditCardStatementPayment(
  storage: PaymentLedgerStorage,
  payment: CreditCardStatementPaymentInput,
  today = getLocalDateKey(),
) {
  return recordCreditCardStatementPayment(storage, payment, today);
}

export function stageCreditCardStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  payment: CreditCardStatementPaymentInput,
  today = getLocalDateKey(),
  openedOn = today,
) {
  const { pending, transactions } = storage;
  return runCollectionCommand(pending, async () => {
    const existing = pending.get(getPendingStatementPaymentKey(payment));
    if (existing) {
      if (
        existing.id !== payment.id ||
        existing.amountInCents !== payment.amountInCents ||
        existing.movementDate !== payment.movementDate ||
        existing.accountId !== payment.accountId
      ) {
        throw new StatementPaymentInputError(
          "Resume the payment already in progress.",
        );
      }
      return;
    }

    await Promise.all([
      preloadStatementPaymentContext(storage),
      preloadRecoverableCollection(transactions),
    ]);
    const card = storage.cards.get(payment.cardId);
    // An empty cycle selected while open can close during account registration.
    const retainedMonth =
      card && isLocalDateKey(openedOn) && openedOn <= today
        ? getCreditCardStatementForDate(card, openedOn).month
        : undefined;
    validateStatementPayment(
      storage,
      payment,
      payment,
      today,
      retainedMonth === payment.statementMonth ? retainedMonth : undefined,
    );
    await pending
      .insert({ ...payment, openedOn }, { optimistic: false })
      .when("settled");
  });
}

export function submitPendingCreditCardStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  payment: CreditCardStatementPaymentInput,
  today = getLocalDateKey(),
) {
  const { pending, transactions } = storage;
  return runCollectionCommand(pending, async () => {
    const attempt = pending.get(getPendingStatementPaymentKey(payment));
    if (attempt?.id !== payment.id) {
      throw new StatementPaymentInputError(
        "This payment attempt could not be found.",
      );
    }

    await preloadRecoverableCollection(transactions);
    if (getRecordedStatementPayment(transactions.get(attempt.id), attempt))
      return;
    await recordCreditCardStatementPayment(
      storage,
      attempt,
      today,
      attempt.statementMonth,
    );
  });
}

function finishPendingStatementPayment(
  {
    pending,
    transactions,
  }: Pick<CreditCardStatementPaymentStorage, "pending" | "transactions">,
  payment: CreditCardStatementPaymentInput,
  action: "acknowledge" | "edit",
) {
  return runCollectionCommand(pending, async () => {
    const key = getPendingStatementPaymentKey(payment);
    const attempt = pending.get(key);
    if (attempt?.id !== payment.id) return;

    await preloadRecoverableCollection(transactions);
    const recorded = getRecordedStatementPayment(
      transactions.get(attempt.id),
      attempt,
    );
    if (action === "acknowledge" && !recorded) {
      throw new StatementPaymentInputError(
        "This payment has not been recorded yet.",
      );
    }
    if (action === "edit" && recorded) {
      throw new StatementPaymentInputError(
        "This payment has already been recorded.",
      );
    }
    await pending.delete(key, { optimistic: false }).when("settled");
  });
}

export function acknowledgeCreditCardStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  payment: CreditCardStatementPaymentInput,
) {
  return finishPendingStatementPayment(storage, payment, "acknowledge");
}

export function reopenUnrecordedStatementPayment(
  storage: CreditCardStatementPaymentStorage,
  payment: CreditCardStatementPaymentInput,
) {
  return finishPendingStatementPayment(storage, payment, "edit");
}

export { formatBrlAmountInput as formatStatementPaymentAmountInput } from "../../shared/finance/format-brl-amount";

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
  {
    pending,
    transactions,
  }: Pick<CreditCardStatementPaymentStorage, "pending" | "transactions">,
  id: string,
) {
  return runCollectionCommand(pending, async () => {
    await preloadRecoverableCollection(transactions);
    const payment = transactions.get(id);
    if (payment?.statementPayment) {
      const key = getPendingStatementPaymentKey(payment.statementPayment);
      if (pending.get(key)?.id === id) {
        // A later retry must not recreate a payment explicitly deleted from history.
        await pending.delete(key, { optimistic: false }).when("settled");
      }
    }
    await deleteStatementPaymentDebit(transactions, id);
  });
}
