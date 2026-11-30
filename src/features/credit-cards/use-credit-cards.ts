import { useRegisteredItems } from "../../shared/persistence/use-registered-items";
import { getCreditCardCollection } from "./credit-card-collection";

export function useCreditCards() {
  const state = useRegisteredItems(
    getCreditCardCollection,
    "Lastro could not load credit cards.",
  );

  return state.status === "ready"
    ? { status: state.status, cards: state.items }
    : state;
}
