import type { BankTransactionCollection } from "./bank-transaction-collection";

export async function deleteBankTransaction(
  transactions: BankTransactionCollection,
  id: string,
) {
  await transactions.preload();
  const transaction = transactions.get(id);
  if (transaction?.statementPayment) {
    throw new Error("Use the statement payment detail to delete this payment.");
  }
  if (transaction?.recurrenceCharge) {
    throw new Error("Use Undo confirmation to remove this recurring debit.");
  }
  await transactions.delete(id, { optimistic: false }).when("settled");
}
