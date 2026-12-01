import { getLocalDateKey } from "../../shared/finance/local-date";
import { runCollectionCommand } from "../../shared/persistence/run-collection-command";
import {
  getBankRecurrenceCollection,
  writeBankRecurrenceCategory,
  type BankRecurrenceCollection,
} from "../bank-recurrences/bank-recurrence-collection";
import {
  getCreditCardRecurrenceCollection,
  type CreditCardRecurrenceCollection,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { writeCreditCardRecurrenceCategory } from "../credit-card-recurrences/credit-card-recurrence-management";
import {
  getCreditCardPurchaseCollection,
  type CreditCardPurchaseCollection,
} from "../credit-cards/credit-card-purchase-collection";
import type {
  CategoryDeletionImpact,
  CategoryId,
  PendingCategoryDeletion,
} from "./category";
import {
  getPendingCategoryDeletion,
  runCategoryCommand,
  type CategoryCollection,
} from "./category-collection";
import { getCategoryCollection } from "./category-storage";

type CategoryDeletionStorage = {
  categories: CategoryCollection;
  bankRecurrences: BankRecurrenceCollection;
  cardRecurrences: CreditCardRecurrenceCollection;
  purchases: CreditCardPurchaseCollection;
};

export type CategoryDeletionPreview = {
  affectedCount: number;
  impact: CategoryDeletionImpact;
};

type CategoryDeletionConfirmation = {
  impact: CategoryDeletionImpact;
  replacementId?: CategoryId;
};

export async function getCategoryDeletionStorage(): Promise<CategoryDeletionStorage> {
  const [categories, bankRecurrences, cardRecurrences, purchases] =
    await Promise.all([
      getCategoryCollection(),
      getBankRecurrenceCollection(),
      getCreditCardRecurrenceCollection(),
      getCreditCardPurchaseCollection(),
    ]);
  return { categories, bankRecurrences, cardRecurrences, purchases };
}

function withRecurrenceQueues<Result>(
  { bankRecurrences, cardRecurrences }: CategoryDeletionStorage,
  operation: () => Promise<Result>,
) {
  // The caller already holds the catalog queue.
  return runCollectionCommand(bankRecurrences, () =>
    runCollectionCommand(cardRecurrences, operation),
  );
}

function getCurrentPreview(
  { categories, bankRecurrences, cardRecurrences }: CategoryDeletionStorage,
  categoryId: CategoryId,
): CategoryDeletionPreview | undefined {
  const category = categories.get(categoryId);
  if (!category || category.deletedAt) return;

  function activeIds(
    recurrences: readonly {
      id: string;
      endedOn?: string;
      category?: CategoryId;
    }[],
  ) {
    return recurrences
      .filter(
        (recurrence) =>
          !recurrence.endedOn && recurrence.category === categoryId,
      )
      .map(({ id }) => id)
      .sort();
  }

  const bank = activeIds(bankRecurrences.toArray);
  const card = activeIds(cardRecurrences.toArray);
  return { affectedCount: bank.length + card.length, impact: { bank, card } };
}

export function getCategoryDeletionPreview(
  storage: CategoryDeletionStorage,
  categoryId: CategoryId,
) {
  return runCategoryCommand(storage.categories, () =>
    withRecurrenceQueues(storage, async () =>
      getCurrentPreview(storage, categoryId),
    ),
  );
}

async function markCategoryDeleted(
  categories: CategoryCollection,
  categoryId: CategoryId,
  deletedAt: string,
) {
  await categories
    .update(categoryId, { optimistic: false }, (draft) => {
      draft.deletedAt = deletedAt;
      delete draft.pendingDeletion;
    })
    .when("settled");
}

async function finishCategoryDeletion(
  {
    categories,
    bankRecurrences,
    cardRecurrences,
    purchases,
  }: CategoryDeletionStorage,
  categoryId: CategoryId,
  { impact, replacementId, cutoff, requestedAt }: PendingCategoryDeletion,
) {
  // The recurrence writers skip settled replacements and card purchases have stable IDs.
  for (const id of impact.bank) {
    await writeBankRecurrenceCategory(bankRecurrences, id, replacementId);
  }
  for (const id of impact.card) {
    await writeCreditCardRecurrenceCategory(
      { recurrences: cardRecurrences, purchases },
      id,
      replacementId,
      cutoff,
    );
  }
  await markCategoryDeleted(categories, categoryId, requestedAt);
}

export function resumeCategoryDeletion(storage: CategoryDeletionStorage) {
  return runCollectionCommand(storage.categories, async () => {
    const pending = getPendingCategoryDeletion(storage.categories);
    if (pending?.pendingDeletion) {
      const { id, pendingDeletion } = pending;
      await withRecurrenceQueues(storage, () =>
        finishCategoryDeletion(storage, id, pendingDeletion),
      );
    }
  });
}

export async function recoverPendingCategoryDeletion() {
  await resumeCategoryDeletion(await getCategoryDeletionStorage());
}

function hasSameImpact(
  current: CategoryDeletionImpact,
  expected: CategoryDeletionImpact,
) {
  return (["bank", "card"] as const).every((type) => {
    const ids = current[type];
    const expectedIds = expected[type];
    return (
      ids.length === expectedIds.length &&
      ids.every((id, index) => id === expectedIds[index])
    );
  });
}

export function deleteCategory(
  storage: CategoryDeletionStorage,
  categoryId: CategoryId,
  confirmation?: CategoryDeletionConfirmation,
  now = () => new Date(),
) {
  const { categories } = storage;
  return runCollectionCommand(categories, () =>
    withRecurrenceQueues(storage, async () => {
      const pending = getPendingCategoryDeletion(categories);
      if (pending?.pendingDeletion) {
        if (pending.id !== categoryId) {
          throw new Error("Finish the pending category deletion first.");
        }
        try {
          await finishCategoryDeletion(
            storage,
            categoryId,
            pending.pendingDeletion,
          );
          return { status: "deleted" } as const;
        } catch (error: unknown) {
          return { status: "retry-required", error } as const;
        }
      }

      const preview = getCurrentPreview(storage, categoryId);
      if (!preview) return { status: "unavailable" } as const;
      if (confirmation && !hasSameImpact(preview.impact, confirmation.impact)) {
        return { status: "confirmation-changed", ...preview } as const;
      }

      const replacementId = confirmation?.replacementId;
      if (preview.affectedCount > 0 && replacementId === undefined) {
        return { status: "replacement-required", ...preview } as const;
      }

      const timestamp = now();
      if (replacementId === undefined) {
        await markCategoryDeleted(
          categories,
          categoryId,
          timestamp.toISOString(),
        );
        return { status: "deleted" } as const;
      }

      const replacement = categories.get(replacementId);
      if (
        !replacement ||
        replacement.deletedAt ||
        replacementId === categoryId
      ) {
        return { status: "invalid-replacement", ...preview } as const;
      }

      const deletion = {
        impact: preview.impact,
        replacementId,
        cutoff: getLocalDateKey(timestamp),
        requestedAt: timestamp.toISOString(),
      };
      try {
        // Persist the confirmed scope and local date before touching either recurrence collection.
        await categories
          .update(categoryId, { optimistic: false }, (draft) => {
            draft.pendingDeletion = deletion;
          })
          .when("settled");
        await finishCategoryDeletion(storage, categoryId, deletion);
        return { status: "deleted" } as const;
      } catch (error: unknown) {
        return { status: "retry-required", error } as const;
      }
    }),
  );
}
