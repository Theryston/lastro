import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import { getPostedCreditCardPurchases } from "./credit-card-purchase";
import { getCreditCardPurchaseCollection } from "./credit-card-purchase-collection";

export function useCreditCardPurchaseRecords() {
  const state = useCollectionItems(
    getCreditCardPurchaseCollection,
    "Lastro could not load credit card purchases.",
  );

  return state.status === "ready"
    ? { status: state.status, records: state.items }
    : state;
}

export function useCreditCardPurchases() {
  const state = useCreditCardPurchaseRecords();
  return state.status === "ready"
    ? {
        status: state.status,
        purchases: getPostedCreditCardPurchases(state.records),
      }
    : state;
}
