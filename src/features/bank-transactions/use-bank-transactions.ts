import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { useRegisteredItems } from "../../shared/persistence/use-registered-items";
import { getBankTransactionCollection } from "./bank-transaction-collection";

async function getReadableBankTransactionCollection() {
  const transactions = await getBankTransactionCollection();
  await preloadRecoverableCollection(transactions);
  return transactions;
}

export function useBankTransactions() {
  const state = useRegisteredItems(
    getReadableBankTransactionCollection,
    "Lastro could not load bank transactions.",
  );
  return state.status === "ready"
    ? { status: state.status, transactions: state.items }
    : state;
}
