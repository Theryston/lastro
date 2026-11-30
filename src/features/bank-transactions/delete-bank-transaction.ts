import type { createBankTransactionCollection } from "./bank-transaction-collection";

export async function deleteBankTransaction(
  transactions: ReturnType<typeof createBankTransactionCollection>,
  id: string,
) {
  await transactions.preload();
  await transactions.delete(id, { optimistic: false }).when("settled");
}
