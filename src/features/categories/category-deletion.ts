import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  getBankRecurrenceCollection,
  type BankRecurrenceCollection,
} from "../bank-recurrences/bank-recurrence-collection";
import {
  getCreditCardRecurrenceCollection,
  type CreditCardRecurrenceCollection,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import type { CategoryId } from "./category";
import type { CategoryCollection } from "./category-collection";
import { getCategoryCollection } from "./category-storage";

export type CategoryDeletionStorage = {
  categories: CategoryCollection;
  bankRecurrences: BankRecurrenceCollection;
  cardRecurrences: CreditCardRecurrenceCollection;
};

export async function getCategoryDeletionStorage(): Promise<CategoryDeletionStorage> {
  const [categories, bankRecurrences, cardRecurrences] = await Promise.all([
    getCategoryCollection(),
    getBankRecurrenceCollection(),
    getCreditCardRecurrenceCollection(),
  ]);
  return { categories, bankRecurrences, cardRecurrences };
}

export function runCategoryDeletionCommand<Result>(
  { categories, bankRecurrences, cardRecurrences }: CategoryDeletionStorage,
  operation: () => Promise<Result>,
) {
  // Category assignments also take the catalog queue before a recurrence queue.
  return runCollectionCommand(categories, () =>
    runCollectionCommand(bankRecurrences, () =>
      runCollectionCommand(cardRecurrences, operation),
    ),
  );
}

export function getAffectedCategoryRecurrences(
  { bankRecurrences, cardRecurrences }: CategoryDeletionStorage,
  categoryId: CategoryId,
) {
  function activeWithCategory(recurrence: {
    endedOn?: string;
    category?: CategoryId;
  }) {
    return !recurrence.endedOn && recurrence.category === categoryId;
  }

  return {
    bank: bankRecurrences.toArray.filter(activeWithCategory),
    card: cardRecurrences.toArray.filter(activeWithCategory),
  };
}

export function deleteCategory(
  storage: CategoryDeletionStorage,
  categoryId: CategoryId,
) {
  const { categories } = storage;
  return runCategoryDeletionCommand(storage, async () => {
    const category = categories.get(categoryId);
    if (!category || category.deletedAt) {
      return { status: "unavailable" } as const;
    }

    const affected = getAffectedCategoryRecurrences(storage, categoryId);
    const affectedCount = affected.bank.length + affected.card.length;
    if (affectedCount > 0) {
      return { status: "replacement-required", affectedCount } as const;
    }

    await categories
      .update(categoryId, { optimistic: false }, (draft) => {
        draft.deletedAt = new Date().toISOString();
      })
      .when("settled");
    return { status: "deleted" } as const;
  });
}
