import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { runCategoryRecurrenceCommand } from "../categories/category-collection";
import {
  getCreditCardRecurrencePurchaseId,
  type CreditCardRecurrenceChargeLink,
} from "../credit-cards/credit-card-purchase";
import {
  getCreditCardRecurrenceCharge,
  getCreditCardRecurrenceChargeAction,
  getCreditCardRecurrencePurchase,
  getScheduledCreditCardRecurrenceCategory,
  type CreditCardRecurrenceChargeAction,
} from "./credit-card-recurrence";
import type { CreditCardRecurrenceStorage } from "./credit-card-recurrence-collection";

export function correctCreditCardRecurrenceCharge(
  {
    recurrences,
    purchases,
  }: Pick<CreditCardRecurrenceStorage, "recurrences" | "purchases">,
  { recurrenceId, scheduledDate }: CreditCardRecurrenceChargeLink,
  action: CreditCardRecurrenceChargeAction,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    const recurrence = recurrences.get(recurrenceId);
    if (!recurrence) throw new Error("This recurrence could not be found.");
    if (recurrence.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
    if (!isLocalDateKey(today)) throw new Error("Enter a valid date.");

    await preloadRecoverableCollection(purchases);
    const charge = getCreditCardRecurrenceCharge(
      recurrence,
      scheduledDate,
      purchases.toArray,
    );
    if (!charge) throw new Error("This charge could not be found.");
    if (
      action === "restore" &&
      recurrence.endedOn &&
      scheduledDate > recurrence.endedOn
    ) {
      throw new Error("This charge falls after the recurrence ended.");
    }
    if (
      (action === "skip" && charge.status === "skipped") ||
      (action === "remove" && charge.status === "removed") ||
      (action === "restore" &&
        (charge.status === "expected" || charge.status === "posted"))
    )
      return;
    if (
      getCreditCardRecurrenceChargeAction(recurrence, charge, today) !== action
    ) {
      throw new Error(`Could not ${action} this charge.`);
    }

    if (action === "skip") {
      await purchases
        .insert(
          {
            ...getCreditCardRecurrencePurchase(charge),
            recurrenceOutcome: "skipped",
          },
          { optimistic: false },
        )
        .when("settled");
      return;
    }

    const id = getCreditCardRecurrencePurchaseId(charge);
    if (action === "restore" && scheduledDate > today) {
      await purchases.delete(id, { optimistic: false }).when("settled");
      return;
    }

    await purchases
      .update(id, { optimistic: false }, (draft) => {
        if (action === "remove") {
          draft.recurrenceOutcome = "removed";
          return;
        }
        if (draft.recurrenceOutcome === "skipped") {
          draft.category = getScheduledCreditCardRecurrenceCategory(
            recurrence,
            scheduledDate,
          );
        }
        delete draft.recurrenceOutcome;
      })
      .when("settled");
  });
}
