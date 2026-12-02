import {
  getLocalDateKey,
  isLocalDateKey,
} from "../../shared/finance/local-date";
import type { CategoryId } from "../categories/category";
import {
  requireActiveCategory,
  runCategoryRecurrenceCommand,
} from "../categories/category-collection";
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
  category: CategoryId | undefined,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, (categories) => {
    requireActiveCategory(categories, category);
    return writeCreditCardRecurrenceCategory(
      { recurrences, purchases },
      id,
      category,
      today,
    );
  });
}

// Call inside the recurrence queue after validating the category assignment.
export async function writeCreditCardRecurrenceCategory(
  { recurrences, purchases }: RecurrenceManagementStorage,
  id: string,
  category: CategoryId | undefined,
  today: string,
) {
  const recurrence = recurrences.get(id);
  if (!recurrence) {
    throw new Error("This recurrence could not be found.");
  }
  if (recurrence.endedOn) {
    throw new Error("This recurrence has ended.");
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
}

export function endCreditCardRecurrence(
  { recurrences, purchases }: RecurrenceManagementStorage,
  id: string,
  today = getLocalDateKey(),
) {
  return runCategoryRecurrenceCommand(recurrences, async () => {
    const recurrence = recurrences.get(id);
    if (!recurrence) {
      throw new Error("This recurrence could not be found.");
    }
    if (recurrence.pendingEdit)
      throw new Error("Finish the pending recurrence edit first.");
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
