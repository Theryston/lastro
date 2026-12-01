import { useRegisteredItems } from "../../shared/persistence/use-registered-items";
import {
  getBankTransactionCollection,
  preloadBankTransactions,
} from "./bank-transaction-collection";

async function getReadableBankTransactionCollection() {
  const transactions = await getBankTransactionCollection();
  await preloadBankTransactions(transactions);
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
