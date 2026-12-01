import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import { getCreditCardRecurrenceCollection } from "./credit-card-recurrence-collection";

export function useCreditCardRecurrences() {
  const state = useCollectionItems(
    getCreditCardRecurrenceCollection,
    "Lastro could not load credit card recurrences.",
  );

  return state.status === "ready"
    ? { status: state.status, recurrences: state.items }
    : state;
}
