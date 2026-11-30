import { useRegisteredItems } from "../../shared/persistence/use-registered-items";
import { getBankAccountCollection } from "./bank-account-collection";

export function useBankAccounts() {
  const state = useRegisteredItems(
    getBankAccountCollection,
    "Lastro could not load bank accounts.",
  );

  return state.status === "ready"
    ? { status: state.status, accounts: state.items }
    : state;
}
