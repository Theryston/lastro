import { formatLocalDateInput } from "../../shared/finance/local-date";
import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { getAvailableCreditByCard } from "../credit-cards/credit-card";
import { createCreditCardCollection } from "../credit-cards/credit-card-collection";
import { getPostedCreditCardPurchases } from "../credit-cards/credit-card-purchase";
import { createCreditCardPurchaseCollection } from "../credit-cards/credit-card-purchase-collection";
import { getCreditCardStatement } from "../credit-cards/credit-card-statement";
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

function createTestStorage(
  persistence: Parameters<typeof createCreditCardRecurrenceCollection>[0],
) {
  const cards = createCreditCardCollection(persistence);
  const recurrences = createCreditCardRecurrenceCollection(persistence);
  const purchases = createCreditCardPurchaseCollection(persistence);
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
      ]);
    },
  };
}

export function testCreditCardRecurrenceSaveReopen() {
  const today = "2028-02-25";
  const recurrenceId = "swimming";
  const reviewed = reviewCreditCardRecurrence(
    {
      cardId: card.id,
      amount: "75,20",
      description: " Swimming ",
      category: "physical-activity",
      frequency: "weekly",
      date: formatLocalDateInput(today),
    },
    [card],
    today,
  );
  if (!reviewed.recurrence) {
    throw new Error(
      "A complete card schedule starting today must be reviewable.",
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
          "Saving a charge due today must post once, even when retried.",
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
        recovered.frequency !== "weekly" ||
        recovered.firstScheduledDate !== today
      ) {
        throw new Error("The reviewed card schedule must survive reopening.");
      }

      const charge = getCreditCardRecurrenceCharge(
        recovered,
        today,
        purchases.toArray,
      );
      const history = getCreditCardRecurrenceHistory(
        recovered,
        purchases.toArray,
      );
      const posted = getPostedCreditCardPurchases(purchases.toArray);
      const statement = getCreditCardStatement(
        card,
        "2028-02-26",
        posted,
        "2028-02",
      );
      if (
        charge?.status !== "posted" ||
        history.length !== 1 ||
        history[0]?.status !== "posted" ||
        posted.length !== 1 ||
        posted[0]?.purchaseDate !== today ||
        posted[0]?.id !== charge.purchaseId ||
        statement.month !== "2028-02" ||
        statement.status !== "Closed" ||
        statement.totalInCents !== 7_520n ||
        getAvailableCreditByCard([card], posted).get(card.id) !== -520n
      ) {
        throw new Error(
          "The saved charge must recover once in its closing-day statement and reduce available credit.",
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
    category: "other",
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
    category: "other",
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

      const january = getCreditCardStatement(
        card,
        reopenedOn,
        posted,
        "2028-01",
      );
      const february = getCreditCardStatement(
        card,
        reopenedOn,
        posted,
        "2028-02",
      );
      const march = getCreditCardStatement(card, reopenedOn, posted, "2028-03");
      const april = getCreditCardStatement(card, reopenedOn, posted);
      if (
        january.status !== "Closed" ||
        january.totalInCents !== 4_000n ||
        february.status !== "Closed" ||
        february.totalInCents !== 6_500n ||
        march.status !== "Closed" ||
        march.totalInCents !== 6_500n ||
        april.month !== "2028-04" ||
        april.totalInCents !== 2_500n
      ) {
        throw new Error(
          "Recovered purchases must follow the inclusive statement closing day.",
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
          category: "other",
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
          (charge) => charge.status !== "posted" || charge.category !== "other",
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
      if (
        posted.length !== 3 ||
        statement.totalInCents !== 1_200n ||
        statement.purchases[0]?.purchaseDate !== nextDate ||
        statement.purchases[0]?.category !== "physical-activity"
      ) {
        throw new Error(
          "Automatic posting must use the new category on the next charge, and the statement must recover it.",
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
      if (
        posted.length !== 2 ||
        statement.status !== "Closed" ||
        statement.totalInCents !== 2_400n
      ) {
        throw new Error(
          "Ending must keep history in the original statement and stop automatic posting.",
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
