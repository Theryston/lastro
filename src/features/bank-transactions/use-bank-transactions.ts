import { useRegisteredItems } from "../../shared/persistence/use-registered-items";
import { getBankTransactionCollection } from "./bank-transaction-collection";

export function useBankTransactions() {
  const state = useRegisteredItems(
    getBankTransactionCollection,
    "Lastro could not load bank transactions.",
  );
  return state.status === "ready"
    ? { status: state.status, transactions: state.items }
    : state;
}
