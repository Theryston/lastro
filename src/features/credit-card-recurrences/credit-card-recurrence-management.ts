import {
  isExpenseCategory,
  type ExpenseCategory,
} from "../../shared/finance/expense-category";
import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import { getScheduledCreditCardRecurrenceCategory } from "./credit-card-recurrence";
import type { CreditCardRecurrenceStorage } from "./credit-card-recurrence-collection";
import { postDueCreditCardRecurrenceCharges } from "./credit-card-recurrence-posting";

type RecurrenceManagementStorage = Pick<
  CreditCardRecurrenceStorage,
  "recurrences" | "purchases"
>;

export function changeCreditCardRecurrenceCategory(
  { recurrences, purchases }: RecurrenceManagementStorage,
  id: string,
  category: ExpenseCategory,
  today = getLocalDateKey(),
) {
  return runCollectionCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
    if (recurrence.endedOn) {
      throw new Error("This recurrence has ended.");
    }
    if (!isExpenseCategory(category)) {
      throw new Error("Select a valid category.");
    }
    if (!isLocalDateKey(today)) {
      throw new Error("Enter a valid date.");
    }
    if (category === recurrence.category) return;

    await postDueCreditCardRecurrenceCharges(purchases, [recurrence], today);

    const categoryHistory = (recurrence.categoryHistory ?? []).filter(
      ({ through }) => through < today,
    );
    categoryHistory.push({
      through: today,
      category: getScheduledCreditCardRecurrenceCategory(recurrence, today),
    });
    await recurrences
      .update(id, { optimistic: false }, (draft) => {
        draft.category = category;
        draft.categoryHistory = categoryHistory;
      })
      .when("settled");
  });
}

export function endCreditCardRecurrence(
  { recurrences, purchases }: RecurrenceManagementStorage,
  id: string,
  today = getLocalDateKey(),
) {
  return runCollectionCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
    if (recurrence.endedOn) return;
    if (!isLocalDateKey(today)) {
      throw new Error("Enter a valid end date.");
    }

    await postDueCreditCardRecurrenceCharges(purchases, [recurrence], today);
    await recurrences
      .update(id, { optimistic: false }, (draft) => {
        draft.endedOn = today;
      })
      .when("settled");
  });
}
