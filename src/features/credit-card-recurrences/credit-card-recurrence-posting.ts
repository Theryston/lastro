import { getLocalDateKey } from "../../shared/finance/local-date";
import type { CreditCardPurchaseCollection } from "../credit-cards/credit-card-purchase-collection";
import {
  getDueCreditCardRecurrenceCharges,
  type CreditCardRecurrence,
} from "./credit-card-recurrence";
import {
  postCreditCardRecurrenceCharge,
  runCreditCardRecurrenceCommand,
  type CreditCardRecurrenceStorage,
} from "./credit-card-recurrence-collection";

export function processDueCreditCardRecurrences(
  {
    recurrences,
    purchases,
  }: Pick<CreditCardRecurrenceStorage, "recurrences" | "purchases">,
  today = getLocalDateKey(),
) {
  return runCreditCardRecurrenceCommand(recurrences, () =>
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
  await purchases.preload();
  for (const charge of getDueCreditCardRecurrenceCharges(
    recurrences,
    today,
    purchases.toArray,
  )) {
    await postCreditCardRecurrenceCharge(purchases, charge);
  }
}
