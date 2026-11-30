import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import { getCreditCardPurchaseCollection } from "./credit-card-purchase-collection";

export function useCreditCardPurchases() {
  const state = useCollectionItems(
    getCreditCardPurchaseCollection,
    "Lastro could not load credit card purchases.",
  );

  return state.status === "ready"
    ? { status: state.status, purchases: state.items }
    : state;
}
