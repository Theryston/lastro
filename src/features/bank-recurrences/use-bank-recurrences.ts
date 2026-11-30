import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import { getBankRecurrenceCollection } from "./bank-recurrence-collection";

export function useBankRecurrences() {
  const state = useCollectionItems(
    getBankRecurrenceCollection,
    "Lastro could not load bank recurrences.",
  );
  return state.status === "ready"
    ? { status: state.status, recurrences: state.items }
    : state;
}
