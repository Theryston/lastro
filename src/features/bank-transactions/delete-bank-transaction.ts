import type { BankTransactionCollection } from "./bank-transaction-collection";

export async function deleteBankTransaction(
  transactions: BankTransactionCollection,
  id: string,
) {
  await transactions.preload();
  if (transactions.get(id)?.recurrenceCharge) {
    throw new Error("Use the linked charge to undo this recurring debit.");
  }
  await transactions.delete(id, { optimistic: false }).when("settled");
}
