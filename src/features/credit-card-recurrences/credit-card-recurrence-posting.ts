import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { getLocalDateKey } from "../../shared/finance/local-date";
import { runCategoryRecurrenceCommand } from "../categories/category-collection";
import { type CreditCardPurchaseCollection } from "../credit-cards/credit-card-purchase-collection";
import {
  getDueCreditCardRecurrenceCharges,
  type CreditCardRecurrence,
} from "./credit-card-recurrence";
import {
  postCreditCardRecurrenceCharge,
  type CreditCardRecurrenceStorage,
} from "./credit-card-recurrence-collection";

export function processDueCreditCardRecurrences(
  {
    recurrences,
    purchases,
  }: Pick<CreditCardRecurrenceStorage, "recurrences" | "purchases">,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, () =>
    postDueCreditCardRecurrenceCharges(purchases, recurrences.toArray, today),
  );
}

// Keep posting and any subsequent recurrence changes in the same command.
export async function postDueCreditCardRecurrenceCharges(
  purchases: CreditCardPurchaseCollection,
  recurrences: readonly CreditCardRecurrence[],
  today: string,
) {
  if (recurrences.length === 0) return;
  await preloadRecoverableCollection(purchases);
  const failures: unknown[] = [];
  for (const charge of getDueCreditCardRecurrenceCharges(
    recurrences,
    today,
    purchases.toArray,
  )) {
    try {
      await postCreditCardRecurrenceCharge(purchases, charge);
    } catch (error: unknown) {
      failures.push(error);
      if (purchases.status !== "ready") break;
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      "Could not post all scheduled card charges.",
    );
  }
}
