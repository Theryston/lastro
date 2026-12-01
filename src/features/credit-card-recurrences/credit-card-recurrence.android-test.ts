import { formatLocalDateInput } from "../../shared/finance/local-date";
import { RecurrenceDateError } from "../../shared/finance/recurrence-terms";
import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { resolveCategory } from "../categories/category";
import { createCategory } from "../categories/category-collection";
import { getAvailableCreditByCard } from "../credit-cards/credit-card";
import { createCreditCardCollection } from "../credit-cards/credit-card-collection";
import { getPostedCreditCardPurchases } from "../credit-cards/credit-card-purchase";
import {
  createCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
} from "../credit-cards/credit-card-purchase-collection";
import { getCreditCardStatement } from "../credit-cards/credit-card-statement";
import { getMonthlyFixedCosts } from "../fixed-costs/monthly-fixed-costs";
import {
  getCreditCardRecurrenceCharge,
  getCreditCardRecurrenceCharges,
  getCreditCardRecurrenceHistory,
  getNextCreditCardRecurrenceCharge,
} from "./credit-card-recurrence";
import {
  createCreditCardRecurrenceCollection,
  registerCreditCardRecurrence,
} from "./credit-card-recurrence-collection";
import { correctCreditCardRecurrenceCharge } from "./credit-card-recurrence-correction";
import { reviewCreditCardRecurrence } from "./credit-card-recurrence-entry";
import {
  changeCreditCardRecurrenceCategory,
  endCreditCardRecurrence,
} from "./credit-card-recurrence-management";
import { processDueCreditCardRecurrences } from "./credit-card-recurrence-posting";

const card = {
  id: "everyday-card",
  name: "Everyday",
  limitInCents: 7_000,
  closingDay: 25,
  dueDay: 5,
  registrationOrder: 1,
};

type TestPersistence = Parameters<
  typeof createCreditCardRecurrenceCollection
>[0];

function createTestStorage(
  persistence: TestPersistence,
  purchasePersistence = persistence,
) {
  const cards = createCreditCardCollection(persistence);
  const recurrences = createCreditCardRecurrenceCollection(persistence);
  const purchases = createCreditCardPurchaseCollection(purchasePersistence);
  return {
    cards,
    recurrences,
    purchases,
    async preload() {
      await Promise.all([
        cards.preload(),
        recurrences.preload(),
        purchases.preload(),
      ]);
    },
    async cleanup() {
      await Promise.all([
        cards.cleanup(),
        recurrences.cleanup(),
        purchases.cleanup(),
        recurrences.utils.getCategories().cleanup(),
      ]);
    },
  };
}

export function testCreditCardRecurrenceSaveAfterInterruptedPosting() {
  const today = "2028-02-25";
  const recurrenceId = "swimming";
  let interruptNextWrite = true;

  function createStorage(persistence: TestPersistence) {
    return createTestStorage(persistence, {
      ...persistence,
      resolvePersistenceForCollection(options) {
        const resolved =
          persistence.resolvePersistenceForCollection?.(options) ?? persistence;
        return {
          ...resolved,
          adapter: new Proxy(resolved.adapter, {
            get(adapter, property, receiver) {
              if (property === "applyCommittedTx") {
                return async (
                  ...args: Parameters<typeof adapter.applyCommittedTx>
                ) => {
                  if (interruptNextWrite) {
                    interruptNextWrite = false;
                    throw new Error("The purchase write was interrupted.");
                  }
                  return adapter.applyCommittedTx(...args);
                };
              }

              const value: unknown = Reflect.get(adapter, property, receiver);
              return typeof value === "function" ? value.bind(adapter) : value;
            },
          }),
        };
      },
    });
  }

  return testCollectionReopen(
    "lastro-interrupted-card-recurrence-test",
    createStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      const result = await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        {
          cardId: card.id,
          description: "Swimming",
          amountInCents: 7_520,
          category: "physical-activity",
          frequency: "weekly",
          firstScheduledDate: today,
        },
        today,
      );
      if (result.status !== "first-charge-deferred") {
        throw new Error(
          "The schedule was saved and its first charge should be deferred.",
        );
      }

      await processDueCreditCardRecurrences(storage, today);
      await processDueCreditCardRecurrences(storage, today);
    },
    ({ recurrences, purchases }) => {
      const [recurrence] = recurrences.toArray;
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      const [purchase] = posted;
      const statement = getCreditCardStatement(card, today, posted);
      if (
        recurrences.toArray.length !== 1 ||
        recurrence?.id !== recurrenceId ||
        posted.length !== 1 ||
        purchase?.recurrenceCharge?.recurrenceId !== recurrenceId ||
        purchase.purchaseDate !== today ||
        statement.totalInCents !== 7_520n
      ) {
        throw new Error(
          "Catch-up must recover one charge on the original schedule.",
        );
      }
    },
  );
}

export function testCreditCardRecurrenceSaveReopen() {
  const today = "2028-02-05";
  const firstDate = "2028-01-25";
  const recurrenceId = "swimming";
  const reviewed = reviewCreditCardRecurrence(
    {
      cardId: card.id,
      amount: "75,20",
      description: " Swimming ",
      category: "physical-activity",
      frequency: "monthly",
      date: formatLocalDateInput(firstDate),
    },
    [card],
    today,
  );
  if (!reviewed.recurrence) {
    throw new Error(
      "A card schedule starting on the opening day must be reviewable.",
    );
  }

  return testCollectionReopen(
    "lastro-card-recurrence-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        { ...reviewed.recurrence, firstScheduledDate: "2028-01-24" },
        today,
      ).then(
        () => {
          throw new Error(
            "A first charge in the previous statement was saved.",
          );
        },
        (error: unknown) => {
          if (!(error instanceof RecurrenceDateError)) throw error;
        },
      );
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        reviewed.recurrence,
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        reviewed.recurrence,
        today,
      );
      if (
        getPostedCreditCardPurchases(storage.purchases.toArray).length !== 1
      ) {
        throw new Error(
          "Saving a charge that is already due must post once, even when retried.",
        );
      }
    },
    ({ recurrences, purchases }) => {
      const recovered = recurrences.get(recurrenceId);
      if (
        recovered?.cardId !== card.id ||
        recovered.description !== "Swimming" ||
        recovered.amountInCents !== 7_520 ||
        recovered.category !== "physical-activity" ||
        recovered.frequency !== "monthly" ||
        recovered.firstScheduledDate !== firstDate
      ) {
        throw new Error("The reviewed card schedule must survive reopening.");
      }

      const charge = getCreditCardRecurrenceCharge(
        recovered,
        firstDate,
        purchases.toArray,
      );
      const history = getCreditCardRecurrenceHistory(
        recovered,
        purchases.toArray,
      );
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      const statement = getCreditCardStatement(card, today, posted, "2028-02");
      if (
        charge?.status !== "posted" ||
        history.length !== 1 ||
        history[0]?.status !== "posted" ||
        posted.length !== 1 ||
        posted[0]?.purchaseDate !== firstDate ||
        posted[0]?.id !== charge.purchaseId ||
        statement.month !== "2028-02" ||
        statement.status !== "Open" ||
        statement.totalInCents !== 7_520n ||
        getAvailableCreditByCard([card], posted).get(card.id) !== -520n
      ) {
        throw new Error(
          "The saved charge must recover once in the open statement and reduce available credit.",
        );
      }
    },
  );
}

export function testUncategorizedCreditCardRecurrenceSaveReopen() {
  const today = "2028-02-25";
  const recurrenceId = "swimming";
  const reviewed = reviewCreditCardRecurrence(
    {
      cardId: card.id,
      amount: "12,00",
      description: "Swimming",
      category: "",
      frequency: "monthly",
      date: formatLocalDateInput(today),
    },
    [card],
    today,
  );
  if (!reviewed.recurrence) {
    throw new Error("A card recurrence without a category must be reviewable.");
  }
  const input = reviewed.recurrence;

  return testCollectionReopen(
    "lastro-uncategorized-card-recurrence-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(storage, recurrenceId, input, today);
    },
    ({ recurrences, purchases }) => {
      const recurrence = recurrences.get(recurrenceId);
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      if (
        !recurrence ||
        recurrence.category !== undefined ||
        posted.length !== 1 ||
        posted[0]?.recurrenceCharge?.recurrenceId !== recurrenceId ||
        posted[0].category !== undefined
      ) {
        throw new Error(
          "An uncategorized series and its first automatic purchase must reopen without a category.",
        );
      }
    },
  );
}

export function testFutureCreditCardRecurrenceSaveReopen() {
  const today = "2028-01-01";
  const terms = {
    cardId: card.id,
    amountInCents: 5_000,
    description: "Music lessons",
    category: "subscriptions",
  } as const;

  return testCollectionReopen(
    "lastro-future-card-recurrence-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        "weekly",
        {
          ...terms,
          frequency: "weekly",
          firstScheduledDate: "2028-01-29",
        },
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        "monthly",
        {
          ...terms,
          frequency: "monthly",
          firstScheduledDate: "2028-01-31",
        },
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        "annual",
        {
          ...terms,
          frequency: "annual",
          firstScheduledDate: "2028-02-29",
        },
        today,
      );
    },
    ({ recurrences, purchases }) => {
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      if (
        posted.length !== 0 ||
        getAvailableCreditByCard([card], posted).get(card.id) !== 7_000n
      ) {
        throw new Error(
          "Saving a future schedule must leave available credit unchanged.",
        );
      }

      const weekly = recurrences.get("weekly");
      const monthly = recurrences.get("monthly");
      const annual = recurrences.get("annual");
      if (!weekly || !monthly || !annual) {
        throw new Error("Future schedules must survive reopening.");
      }

      const firstCharge = getNextCreditCardRecurrenceCharge(
        weekly,
        today,
        purchases.toArray,
      );
      if (
        firstCharge?.scheduledDate !== "2028-01-29" ||
        firstCharge.status !== "expected"
      ) {
        throw new Error(
          "The first future charge must be expected on its original date.",
        );
      }

      assertExpectedDates(weekly, "2028-01-01", "2028-02-05", [
        "2028-01-29",
        "2028-02-05",
      ]);
      assertExpectedDates(monthly, "2028-01-01", "2028-03-31", [
        "2028-01-31",
        "2028-02-29",
        "2028-03-31",
      ]);
      assertExpectedDates(annual, "2028-01-01", "2032-03-01", [
        "2028-02-29",
        "2029-02-28",
        "2030-02-28",
        "2031-02-28",
        "2032-02-29",
      ]);
    },
  );
}

export function testCreditCardRecurrenceCatchUpReopen() {
  const createdOn = "2028-01-24";
  const reopenedOn = "2028-03-26";
  const otherCard = { ...card, id: "travel-card", name: "Travel" };
  const terms = {
    cardId: card.id,
    description: "Class subscription",
    category: "subscriptions",
    frequency: "monthly",
  } as const;

  return testCollectionReopen(
    "lastro-card-recurrence-catch-up-test",
    createTestStorage,
    async (storage) => {
      await storage.cards
        .insert([card, otherCard], { optimistic: false })
        .when("settled");
      await registerCreditCardRecurrence(
        storage,
        "closing-day",
        { ...terms, amountInCents: 4_000, firstScheduledDate: "2028-01-25" },
        createdOn,
      );
      await registerCreditCardRecurrence(
        storage,
        "day-after-closing",
        { ...terms, amountInCents: 2_500, firstScheduledDate: "2028-01-26" },
        createdOn,
      );
      await processDueCreditCardRecurrences(storage, createdOn);
    },
    async (storage) => {
      const posted = getPostedCreditCardPurchases(storage.purchases.toArray);
      if (
        posted.length !== 0 ||
        getAvailableCreditByCard(storage.cards.toArray, posted).get(card.id) !==
          7_000n
      ) {
        throw new Error(
          "An unposted schedule must leave available credit unchanged.",
        );
      }

      await Promise.all([
        processDueCreditCardRecurrences(storage, reopenedOn),
        processDueCreditCardRecurrences(storage, reopenedOn),
      ]);
    },
    async (storage) => {
      const posted = getPostedCreditCardPurchases(storage.purchases.toArray);
      const dates = posted.map(({ purchaseDate }) => purchaseDate).sort();
      if (
        dates.join(",") !==
          "2028-01-25,2028-01-26,2028-02-25,2028-02-26,2028-03-25,2028-03-26" ||
        posted.some(
          ({ recurrenceCharge, purchaseDate }) =>
            recurrenceCharge?.scheduledDate !== purchaseDate,
        )
      ) {
        throw new Error(
          "Catch-up must post exactly one linked purchase on each original scheduled date.",
        );
      }

      const february = getCreditCardStatement(
        card,
        reopenedOn,
        posted,
        "2028-02",
      );
      const march = getCreditCardStatement(card, reopenedOn, posted, "2028-03");
      const april = getCreditCardStatement(card, reopenedOn, posted);
      if (
        february.status !== "Overdue" ||
        february.previousMonth !== undefined ||
        february.totalInCents !== 6_500n ||
        march.status !== "Closed" ||
        march.totalInCents !== 6_500n ||
        april.month !== "2028-04" ||
        april.totalInCents !== 6_500n
      ) {
        throw new Error(
          "Recovered purchases on closing day and the following day must appear in the next statement.",
        );
      }

      const available = getAvailableCreditByCard(storage.cards.toArray, posted);
      if (
        available.get(card.id) !== -12_500n ||
        available.get(otherCard.id) !== 7_000n
      ) {
        throw new Error(
          "Caught-up purchases must reduce only their selected card's available credit.",
        );
      }

      await processDueCreditCardRecurrences(storage, reopenedOn);
      if (
        getPostedCreditCardPurchases(storage.purchases.toArray).length !== 6
      ) {
        throw new Error(
          "Retrying catch-up after a restart must leave one purchase per occurrence.",
        );
      }
    },
  );
}

export function testCreditCardRecurrenceCategoryChangeReopen() {
  const createdOn = "2028-01-17";
  const changedOn = "2028-01-25";
  const nextDate = "2028-02-01";
  const recurrenceId = "class-subscription";

  return testCollectionReopen(
    "lastro-card-recurrence-category-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        {
          cardId: card.id,
          description: "Class subscription",
          category: "subscriptions",
          amountInCents: 1_200,
          frequency: "weekly",
          firstScheduledDate: "2028-01-18",
        },
        createdOn,
      );
    },
    (storage) =>
      changeCreditCardRecurrenceCategory(
        storage,
        recurrenceId,
        "physical-activity",
        changedOn,
      ),
    async (storage) => {
      const recurrence = storage.recurrences.get(recurrenceId);
      if (!recurrence || recurrence.category !== "physical-activity") {
        throw new Error("The new future category must survive reopening.");
      }

      const records = storage.purchases.toArray;
      const history = getCreditCardRecurrenceHistory(recurrence, records);
      const nextCharge = getNextCreditCardRecurrenceCharge(
        recurrence,
        changedOn,
        records,
      );
      if (
        history.length !== 2 ||
        history[0]?.scheduledDate !== changedOn ||
        history[1]?.scheduledDate !== "2028-01-18" ||
        history.some(
          (charge) =>
            charge.status !== "posted" || charge.category !== "subscriptions",
        ) ||
        nextCharge?.scheduledDate !== nextDate ||
        nextCharge.category !== "physical-activity"
      ) {
        throw new Error(
          "A category change must preserve the category of past and today's charges and update future charges.",
        );
      }

      await processDueCreditCardRecurrences(storage, nextDate);
    },
    ({ purchases }) => {
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      const statement = getCreditCardStatement(card, nextDate, posted);
      const nextPurchase = statement.purchases.find(
        ({ purchaseDate }) => purchaseDate === nextDate,
      );
      if (
        posted.length !== 3 ||
        statement.totalInCents !== 2_400n ||
        nextPurchase?.category !== "physical-activity"
      ) {
        throw new Error(
          "Automatic posting must use the new category on the next charge, and the statement must recover it.",
        );
      }
    },
  );
}

export function testOptionalCreditCardRecurrenceCategoryChangeReopen() {
  const recurrenceId = "swimming";
  const firstDate = "2028-02-18";
  const changedOn = "2028-02-25";
  const nextSkippedDate = "2028-03-03";
  const clearedOn = "2028-03-10";
  const nextDate = "2028-03-17";
  let categoryId: string;

  return testCollectionReopen(
    "lastro-optional-card-recurrence-category-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        {
          cardId: card.id,
          description: "Swimming",
          amountInCents: 1_200,
          frequency: "weekly",
          firstScheduledDate: firstDate,
        },
        firstDate,
      );
      for (const scheduledDate of [changedOn, nextSkippedDate]) {
        await correctCreditCardRecurrenceCharge(
          storage,
          { recurrenceId, scheduledDate },
          "skip",
          firstDate,
        );
      }

      const created = await createCategory(
        storage.recurrences.utils.getCategories(),
        {
          name: "Swimming lessons",
          icon: "dumbbell",
        },
      );
      if (!("category" in created)) throw new Error(created.error);
      categoryId = created.category.id;
      await changeCreditCardRecurrenceCategory(
        storage,
        recurrenceId,
        categoryId,
        changedOn,
      );
    },
    async (storage) => {
      const { recurrences, purchases } = storage;
      const recurrence = recurrences.get(recurrenceId);
      const categories = recurrences.utils.getCategories();
      await categories.preload();
      const assigned = resolveCategory(
        categories.toArray,
        recurrence?.category,
      );
      if (
        !recurrence ||
        assigned?.name !== "Swimming lessons" ||
        assigned.icon !== "dumbbell"
      ) {
        throw new Error(
          "An assigned custom series category must resolve after reopening.",
        );
      }
      const history = getCreditCardRecurrenceHistory(
        recurrence,
        purchases.toArray,
      );
      if (
        history.length !== 3 ||
        history[0]?.status !== "skipped" ||
        history[1]?.status !== "skipped" ||
        history[2]?.status !== "posted" ||
        history.some(({ category }) => category !== undefined)
      ) {
        throw new Error(
          "Recorded category-less purchases and skips must remain uncategorized.",
        );
      }

      for (const scheduledDate of [changedOn, nextSkippedDate]) {
        await correctCreditCardRecurrenceCharge(
          storage,
          { recurrenceId, scheduledDate },
          "restore",
          clearedOn,
        );
      }
      await changeCreditCardRecurrenceCategory(
        storage,
        recurrenceId,
        undefined,
        clearedOn,
      );
      await processDueCreditCardRecurrences(storage, nextDate);
    },
    ({ recurrences, purchases }) => {
      const recurrence = recurrences.get(recurrenceId);
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      const byDate = new Map(
        posted.map((purchase) => [purchase.purchaseDate, purchase]),
      );
      if (
        !recurrence ||
        recurrence.category !== undefined ||
        posted.length !== 5 ||
        !byDate.has(changedOn) ||
        byDate.get(changedOn)?.category !== undefined ||
        byDate.get(nextSkippedDate)?.category !== categoryId ||
        byDate.get(clearedOn)?.category !== categoryId ||
        !byDate.has(nextDate) ||
        byDate.get(nextDate)?.category !== undefined
      ) {
        throw new Error(
          "Restoring due skips and clearing the category must use the assignment effective on each charge date.",
        );
      }
    },
  );
}

export function testCreditCardRecurrenceEndReopen() {
  const firstDate = "2028-01-18";
  const endedOn = "2028-01-25";
  const cancelledDate = "2028-02-01";
  const recurrenceId = "class-subscription";

  return testCollectionReopen(
    "lastro-card-recurrence-end-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        recurrenceId,
        {
          cardId: card.id,
          description: "Class subscription",
          category: "physical-activity",
          amountInCents: 1_200,
          frequency: "weekly",
          firstScheduledDate: firstDate,
        },
        firstDate,
      );
    },
    (storage) => endCreditCardRecurrence(storage, recurrenceId, endedOn),
    async (storage) => {
      await endCreditCardRecurrence(storage, recurrenceId, cancelledDate);
      await processDueCreditCardRecurrences(storage, cancelledDate);
      const recurrence = storage.recurrences.get(recurrenceId);
      if (recurrence?.endedOn !== endedOn) {
        throw new Error(
          "The original end date must survive a reopen and retry.",
        );
      }
      const records = storage.purchases.toArray;
      const history = getCreditCardRecurrenceHistory(recurrence, records);
      if (
        history.length !== 2 ||
        history[0]?.scheduledDate !== endedOn ||
        history[1]?.scheduledDate !== firstDate ||
        history.some(({ status }) => status !== "posted") ||
        getCreditCardRecurrenceCharge(recurrence, cancelledDate, records)
          ?.status !== "cancelled" ||
        getNextCreditCardRecurrenceCharge(recurrence, endedOn, records)
      ) {
        throw new Error(
          "Ending must preserve both earlier and today's charges and cancel later charges.",
        );
      }

      const posted = getPostedCreditCardPurchases(records);
      const statement = getCreditCardStatement(
        card,
        cancelledDate,
        posted,
        "2028-01",
      );
      const nextStatement = getCreditCardStatement(card, cancelledDate, posted);
      if (
        posted.length !== 2 ||
        statement.status !== "Closed" ||
        statement.purchases[0]?.purchaseDate !== firstDate ||
        statement.totalInCents !== 1_200n ||
        nextStatement.month !== "2028-02" ||
        nextStatement.purchases[0]?.purchaseDate !== endedOn ||
        nextStatement.totalInCents !== 1_200n
      ) {
        throw new Error(
          "Ending must preserve the purchases in their respective statements and stop automatic posting.",
        );
      }
    },
  );
}

function assertExpectedDates(
  recurrence: Parameters<typeof getCreditCardRecurrenceCharge>[0],
  from: string,
  through: string,
  dates: string[],
) {
  const charges = getCreditCardRecurrenceCharges([recurrence], {
    from,
    through,
  });
  if (
    charges.length !== dates.length ||
    charges.some(
      (charge, index) =>
        charge.scheduledDate !== dates[index] || charge.status !== "expected",
    )
  ) {
    throw new Error(
      `Unexpected dates for the ${recurrence.frequency} schedule.`,
    );
  }
}

export function testCreditCardRecurrenceSkipReopen() {
  const today = "2028-01-18";
  const charge = { recurrenceId: "swimming", scheduledDate: "2028-01-20" };

  return testCollectionReopen(
    "lastro-card-recurrence-skip-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        charge.recurrenceId,
        {
          cardId: card.id,
          description: "Swimming",
          category: "physical-activity",
          amountInCents: 1_200,
          frequency: "monthly",
          firstScheduledDate: charge.scheduledDate,
        },
        today,
      );
      assertCorrectionTotals(storage, today, [0n, 1_200n, 7_000n, 1_200n, 1]);
      await correctCreditCardRecurrenceCharge(storage, charge, "skip", today);
      assertCorrectionTotals(storage, today, [0n, 0n, 7_000n, 0n, 0]);
    },
    async (storage) => {
      await processDueCreditCardRecurrences(storage, charge.scheduledDate);
      const recurrence = storage.recurrences.get(charge.recurrenceId);
      if (
        !recurrence ||
        getCreditCardRecurrenceHistory(recurrence, storage.purchases.toArray)[0]
          ?.status !== "skipped"
      ) {
        throw new Error(
          "Automatic posting after restart must preserve a skip.",
        );
      }
      assertCorrectionTotals(storage, charge.scheduledDate, [
        0n,
        0n,
        7_000n,
        0n,
        0,
      ]);
    },
  );
}

export function testCreditCardRecurrenceRemovalReopen() {
  const today = "2028-01-20";
  const charge = { recurrenceId: "swimming", scheduledDate: today };
  const purchase = {
    cardId: card.id,
    description: "Swimming",
    category: "physical-activity",
    amountInCents: 1_200,
  } as const;

  return testCollectionReopen(
    "lastro-card-recurrence-removal-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        charge.recurrenceId,
        { ...purchase, frequency: "monthly", firstScheduledDate: today },
        today,
      );
      assertCorrectionTotals(storage, today, [1_200n, 0n, 5_800n, 1_200n, 1]);
      await correctCreditCardRecurrenceCharge(storage, charge, "remove", today);
      assertCorrectionTotals(storage, today, [0n, 0n, 7_000n, 0n, 0]);

      await saveOneOffCreditCardPurchase(storage.purchases, {
        ...purchase,
        id: "manual-correction",
        purchaseDate: today,
      });
    },
    async (storage) => {
      await processDueCreditCardRecurrences(storage, today);
      const records = storage.purchases.toArray;
      const recurrence = storage.recurrences.get(charge.recurrenceId);
      const posted = getPostedCreditCardPurchases(records);
      if (
        !recurrence ||
        getCreditCardRecurrenceHistory(recurrence, records)[0]?.status !==
          "removed" ||
        posted.length !== 1 ||
        posted[0]?.id !== "manual-correction" ||
        posted[0]?.recurrenceCharge
      ) {
        throw new Error(
          "Reprocessing must preserve the removal and a similar one-off purchase.",
        );
      }
      assertCorrectionTotals(storage, today, [1_200n, 0n, 5_800n, 0n, 0]);
    },
  );
}

export function testFutureCreditCardRecurrenceRestoreReopen() {
  const startedOn = "2028-01-18";
  const restoredOn = "2028-01-19";
  const charge = { recurrenceId: "swimming", scheduledDate: "2028-01-20" };

  return testCollectionReopen(
    "lastro-future-card-recurrence-restore-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        charge.recurrenceId,
        {
          cardId: card.id,
          description: "Swimming",
          category: "subscriptions",
          amountInCents: 1_200,
          frequency: "monthly",
          firstScheduledDate: charge.scheduledDate,
        },
        startedOn,
      );
      await correctCreditCardRecurrenceCharge(
        storage,
        charge,
        "skip",
        startedOn,
      );
      await changeCreditCardRecurrenceCategory(
        storage,
        charge.recurrenceId,
        "physical-activity",
        startedOn,
      );
      await correctCreditCardRecurrenceCharge(
        storage,
        charge,
        "restore",
        restoredOn,
      );
    },
    async (storage) => {
      assertCorrectionTotals(storage, restoredOn, [
        0n,
        1_200n,
        7_000n,
        1_200n,
        1,
      ]);
      const { recurrences, purchases } = storage;
      const statement = getCreditCardStatement(
        card,
        restoredOn,
        purchases.toArray,
        undefined,
        recurrences.toArray,
      );
      if (
        statement.status !== "Open" ||
        statement.forecast.charges[0]?.scheduledDate !== charge.scheduledDate ||
        statement.forecast.charges[0]?.category !== "physical-activity"
      ) {
        throw new Error(
          "The restored future charge must use the category scheduled for its date.",
        );
      }
      await processDueCreditCardRecurrences(storage, charge.scheduledDate);
      assertCorrectionTotals(storage, charge.scheduledDate, [
        1_200n,
        0n,
        5_800n,
        1_200n,
        1,
      ]);
    },
  );
}

export function testDueCreditCardRecurrenceRestoreReopen() {
  const startedOn = "2028-01-18";
  const endedOn = "2028-01-21";
  const charge = { recurrenceId: "swimming", scheduledDate: "2028-01-20" };
  const laterCharge = { ...charge, scheduledDate: "2028-02-20" };
  const afterClosing = "2028-01-26";

  function getRestoredPurchase(storage: ReturnType<typeof createTestStorage>) {
    const statement = getCreditCardStatement(
      card,
      afterClosing,
      storage.purchases.toArray,
      "2028-01",
      storage.recurrences.toArray,
    );
    const [purchase] = statement.purchases;
    if (
      statement.status !== "Closed" ||
      statement.totalInCents !== 1_200n ||
      statement.purchases.length !== 1 ||
      !purchase ||
      purchase.purchaseDate !== charge.scheduledDate ||
      purchase.recurrenceCharge?.recurrenceId !== charge.recurrenceId ||
      purchase.category !== "physical-activity"
    ) {
      throw new Error(
        "A due restore must post once in the original statement using the category effective on its date.",
      );
    }
    return purchase;
  }

  let originalPurchaseId: string;
  return testCollectionReopen(
    "lastro-due-card-recurrence-restore-test",
    createTestStorage,
    async (storage) => {
      await storage.cards.insert(card, { optimistic: false }).when("settled");
      await registerCreditCardRecurrence(
        storage,
        charge.recurrenceId,
        {
          cardId: card.id,
          description: "Swimming",
          category: "subscriptions",
          amountInCents: 1_200,
          frequency: "monthly",
          firstScheduledDate: charge.scheduledDate,
        },
        startedOn,
      );
      await correctCreditCardRecurrenceCharge(
        storage,
        charge,
        "skip",
        startedOn,
      );
      await correctCreditCardRecurrenceCharge(
        storage,
        laterCharge,
        "skip",
        startedOn,
      );
      await changeCreditCardRecurrenceCategory(
        storage,
        charge.recurrenceId,
        "physical-activity",
        "2028-01-19",
      );
      await changeCreditCardRecurrenceCategory(
        storage,
        charge.recurrenceId,
        "subscriptions",
        endedOn,
      );
      await endCreditCardRecurrence(storage, charge.recurrenceId, endedOn);
    },
    async (storage) => {
      await correctCreditCardRecurrenceCharge(
        storage,
        laterCharge,
        "restore",
        afterClosing,
      ).then(
        () => {
          throw new Error(
            "Restore must reject a charge scheduled after the series ended.",
          );
        },
        () => {},
      );
      const recurrence = storage.recurrences.get(charge.recurrenceId);
      if (
        !recurrence ||
        getCreditCardRecurrenceHistory(
          recurrence,
          storage.purchases.toArray,
        ).filter(({ status }) => status === "skipped").length !== 2
      ) {
        throw new Error(
          "Both skipped charges must remain in the ended series history.",
        );
      }

      await correctCreditCardRecurrenceCharge(
        storage,
        charge,
        "restore",
        afterClosing,
      );
      originalPurchaseId = getRestoredPurchase(storage).id;
      await correctCreditCardRecurrenceCharge(
        storage,
        charge,
        "remove",
        afterClosing,
      );
    },
    async (storage) => {
      await Promise.all([
        processDueCreditCardRecurrences(storage, afterClosing),
        correctCreditCardRecurrenceCharge(
          storage,
          charge,
          "restore",
          afterClosing,
        ),
        correctCreditCardRecurrenceCharge(
          storage,
          charge,
          "restore",
          afterClosing,
        ),
      ]);
    },
    (storage) => {
      if (getRestoredPurchase(storage).id !== originalPurchaseId) {
        throw new Error(
          "A removed purchase must recover its original identity when restored.",
        );
      }
      assertCorrectionTotals(storage, afterClosing, [
        0n,
        0n,
        5_800n,
        1_200n,
        1,
      ]);
    },
  );
}

function assertCorrectionTotals(
  { recurrences, purchases }: ReturnType<typeof createTestStorage>,
  today: string,
  [posted, expected, available, fixed, count]: [
    bigint,
    bigint,
    bigint,
    bigint,
    number,
  ],
) {
  const records = purchases.toArray;
  const schedules = recurrences.toArray;
  const statement = getCreditCardStatement(
    card,
    today,
    records,
    undefined,
    schedules,
  );
  const [year, month, day] = today.split("-").map(Number);
  const fixedCosts = getMonthlyFixedCosts({
    today: new Date(year, month - 1, day),
    bank: { recurrences: [], transactions: [] },
    creditCard: { recurrences: schedules, records },
  });
  if (
    statement.status !== "Open" ||
    statement.totalInCents !== posted ||
    statement.forecast.totalInCents !== expected ||
    statement.forecast.estimatedClosingTotalInCents !== posted + expected ||
    getAvailableCreditByCard([card], getPostedCreditCardPurchases(records)).get(
      card.id,
    ) !== available ||
    fixedCosts.totalInCents !== fixed ||
    fixedCosts.chargeCount !== count
  ) {
    throw new Error(
      `Unexpected statement, available credit, or fixed costs on ${today}.`,
    );
  }
}
