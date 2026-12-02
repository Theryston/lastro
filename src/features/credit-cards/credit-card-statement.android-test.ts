import { getLocalDateKey } from "../../shared/finance/local-date";
import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createCreditCardRecurrenceCollection,
  registerCreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { processDueCreditCardRecurrences } from "../credit-card-recurrences/credit-card-recurrence-posting";
import { createCreditCardCollection } from "./credit-card-collection";
import {
  createCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  getCreditCardRecurrenceStatementShortcut,
  getCreditCardStatement,
} from "./credit-card-statement";

const everydayCard = {
  id: "everyday-card",
  name: "Everyday",
  limitInCents: 50_000,
  closingDay: 30,
  dueDay: 7,
  registrationOrder: 1,
};

const travelCard = {
  ...everydayCard,
  id: "travel-card",
  name: "Travel",
  registrationOrder: 2,
};

function createStatementStorage(
  persistence: Parameters<typeof createCreditCardCollection>[0],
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
        recurrences.utils.getCategories().cleanup(),
      ]);
    },
  };
}

export function testCreditCardStatementClosingReopen() {
  const card = { ...everydayCard, closingDay: 10, dueDay: 15 };
  const otherCard = { ...travelCard, closingDay: 10, dueDay: 15 };
  const beforeClosing = getLocalDateKey(new Date(2026, 10, 9, 23, 59));
  const closingDay = getLocalDateKey(new Date(2026, 10, 10, 0, 0));
  const nextDay = "2026-11-11";
  const purchases = [
    [card.id, "Groceries", 1_000, "2026-11-09"],
    [card.id, "Lunch", 2_000, "2026-11-10"],
    [card.id, "Books", 4_000, "2026-11-11"],
    [card.id, "Coffee", 500, "2026-09-09"],
    [otherCard.id, "Train fare", 5_000, "2026-10-10"],
    [otherCard.id, "Hotel", 6_000, "2026-11-10"],
    [card.id, "Membership", 7_000, "2027-02-10"],
  ] as const;

  return testCollectionReopen(
    "lastro-card-statement-closing-test",
    createStatementStorage,
    async (storage) => {
      await storage.cards
        .insert([card, otherCard], { optimistic: false })
        .when("settled");
      for (const [
        cardId,
        description,
        amountInCents,
        purchaseDate,
      ] of purchases) {
        await saveOneOffCreditCardPurchase(storage.purchases, {
          id: description,
          cardId,
          description,
          amountInCents,
          purchaseDate,
        });
      }
    },
    (storage) => {
      const recoveredCard = storage.cards.get(card.id);
      if (!recoveredCard) throw new Error("The selected card must reopen.");

      const purchasesOldestFirst = [...storage.purchases.toArray].sort(
        (first, second) =>
          first.purchaseDate.localeCompare(second.purchaseDate),
      );
      const getStatement = (asOf: string, month?: string) =>
        getCreditCardStatement(
          recoveredCard,
          asOf,
          purchasesOldestFirst,
          month,
          storage.recurrences.toArray,
        );

      const beforeMidnight = getStatement(beforeClosing);
      if (
        beforeMidnight.status !== "Open" ||
        beforeMidnight.closingDate !== "2026-11-10" ||
        beforeMidnight.totalInCents !== 1_000n ||
        beforeMidnight.nextMonth !== undefined
      ) {
        throw new Error(
          "The statement must stay open until midnight at the start of its closing day.",
        );
      }

      const current = getStatement(closingDay);
      const previous = getStatement(closingDay, current.previousMonth);
      if (
        previous.status !== "Closed" ||
        previous.month !== "2026-11" ||
        previous.nextMonth !== "2026-12" ||
        previous.totalInCents !== 1_000n ||
        previous.purchases[0]?.id !== "Groceries"
      ) {
        throw new Error(
          "The statement must close at midnight with the previous day's purchase and total R$10.",
        );
      }

      if (
        current.status !== "Open" ||
        current.month !== "2026-12" ||
        current.firstDate !== closingDay ||
        current.totalInCents !== 2_000n ||
        current.purchases[0]?.id !== "Lunch"
      ) {
        throw new Error("The closing-day purchase must start the next cycle.");
      }

      const returned = getStatement(nextDay, previous.nextMonth);
      if (
        returned.status !== "Open" ||
        returned.month !== "2026-12" ||
        returned.totalInCents !== 6_000n ||
        returned.purchases.map(({ id }) => id).join(",") !== "Books,Lunch" ||
        returned.previousMonth !== "2026-11" ||
        returned.nextMonth !== undefined
      ) {
        throw new Error(
          "The open statement must list the purchases newest first and total R$60.",
        );
      }

      const earlier = getStatement(nextDay, previous.previousMonth);
      if (
        earlier.month !== "2026-09" ||
        earlier.previousMonth !== undefined ||
        earlier.nextMonth !== "2026-11" ||
        getStatement(nextDay, "2026-10").month !== current.month ||
        getStatement(nextDay, "2027-02").month !== current.month
      ) {
        throw new Error(
          "History must skip cycles without purchases for this card and keep future cycles out.",
        );
      }

      const emptyOpen = getStatement("2026-12-11");
      if (
        emptyOpen.status !== "Open" ||
        emptyOpen.month !== "2027-01" ||
        emptyOpen.totalInCents !== 0n ||
        emptyOpen.purchases.length !== 0
      ) {
        throw new Error("The current cycle must remain available when empty.");
      }

      const monthStartClosing = getCreditCardStatement(
        { ...recoveredCard, closingDay: 1 },
        "2026-12-01",
        storage.purchases.toArray,
        "2026-12",
      );
      if (
        monthStartClosing.month !== "2026-12" ||
        monthStartClosing.status !== "Closed" ||
        monthStartClosing.closingDate !== "2026-12-01" ||
        monthStartClosing.firstDate !== "2026-11-01" ||
        monthStartClosing.nextMonth !== "2027-01"
      ) {
        throw new Error(
          "A statement closing on the first must keep its closing month in history.",
        );
      }
    },
  );
}

export function testCreditCardStatementForecastReopen() {
  const today = "2028-02-27";
  const beforeClosing = "2028-02-28";
  const closingDate = "2028-02-29";
  const afterClosing = "2028-03-01";
  const terms = { category: "subscriptions", frequency: "monthly" } as const;

  return testCollectionReopen(
    "lastro-card-statement-forecast-test",
    createStatementStorage,
    async (storage) => {
      await storage.cards
        .insert([everydayCard, travelCard], { optimistic: false })
        .when("settled");
      await registerCreditCardRecurrence(
        storage,
        "music",
        {
          ...terms,
          cardId: everydayCard.id,
          description: "Music subscription",
          amountInCents: 11_000,
          frequency: "annual",
          firstScheduledDate: beforeClosing,
        },
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        "video",
        {
          ...terms,
          cardId: everydayCard.id,
          description: "Video subscription",
          amountInCents: 9_000,
          frequency: "annual",
          firstScheduledDate: closingDate,
        },
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        "lessons",
        {
          ...terms,
          cardId: everydayCard.id,
          description: "Language lessons",
          amountInCents: 8_000,
          firstScheduledDate: afterClosing,
        },
        today,
      );
      await registerCreditCardRecurrence(
        storage,
        "wifi",
        {
          ...terms,
          cardId: travelCard.id,
          description: "Travel Wi-Fi",
          amountInCents: 7_000,
          firstScheduledDate: beforeClosing,
        },
        today,
      );
    },
    async (storage) => {
      function getStatement(asOf: string, month?: string, card = everydayCard) {
        return getCreditCardStatement(
          card,
          asOf,
          storage.purchases.toArray,
          month,
          storage.recurrences.toArray,
        );
      }

      const forecastOnly = getStatement(today, "2028-03");
      if (
        forecastOnly.status !== "Open" ||
        forecastOnly.closingDate !== closingDate ||
        forecastOnly.totalInCents !== 0n ||
        forecastOnly.forecast.totalInCents !== 11_000n ||
        forecastOnly.forecast.estimatedClosingTotalInCents !== 11_000n ||
        forecastOnly.forecast.charges.length !== 1 ||
        forecastOnly.forecast.charges[0]?.scheduledDate !== beforeClosing ||
        forecastOnly.forecast.charges[0]?.recurrenceId !== "music" ||
        forecastOnly.nextMonth !== undefined
      ) {
        throw new Error(
          "A forecast-only statement must include only its card's charges before the effective closing date.",
        );
      }

      const travelStatement = getStatement(today, undefined, travelCard);
      if (
        travelStatement.status !== "Open" ||
        travelStatement.forecast.charges.length !== 1 ||
        travelStatement.forecast.charges[0]?.recurrenceId !== "wifi" ||
        travelStatement.forecast.totalInCents !== 7_000n
      ) {
        throw new Error("Each card must show its own expected charges.");
      }

      await saveOneOffCreditCardPurchase(storage.purchases, {
        id: "groceries",
        cardId: everydayCard.id,
        description: "Groceries",
        amountInCents: 10_000,
        category: "groceries",
        purchaseDate: today,
      });
      const mixed = getStatement(today);
      if (
        mixed.status !== "Open" ||
        mixed.purchases.length !== 1 ||
        mixed.purchases[0]?.id !== "groceries" ||
        mixed.totalInCents !== 10_000n ||
        mixed.forecast.totalInCents !== 11_000n ||
        mixed.forecast.estimatedClosingTotalInCents !== 21_000n
      ) {
        throw new Error(
          "Posted purchases and expected charges must be separate and sum to the closing estimate.",
        );
      }

      await processDueCreditCardRecurrences(storage, closingDate);
      const posted = getStatement(closingDate);
      if (
        posted.status !== "Open" ||
        posted.firstDate !== closingDate ||
        posted.purchases.length !== 1 ||
        posted.purchases[0]?.recurrenceCharge?.recurrenceId !== "video" ||
        posted.forecast.charges[0]?.recurrenceId !== "lessons" ||
        posted.totalInCents !== 9_000n ||
        posted.forecast.estimatedClosingTotalInCents !== 17_000n
      ) {
        throw new Error(
          "A closing-day charge must post once in the new cycle and stay out of its forecast.",
        );
      }

      const march = getStatement(afterClosing);
      const february = getStatement(afterClosing, march.previousMonth);
      if (
        march.status !== "Open" ||
        march.month !== "2028-03" ||
        march.forecast.charges[0]?.scheduledDate !== afterClosing ||
        february.status !== "Closed" ||
        february.month !== "2028-02" ||
        february.totalInCents !== 21_000n ||
        "forecast" in february ||
        february.nextMonth !== march.month
      ) {
        throw new Error(
          "The previous cycle must be browsable with its recorded total after closing.",
        );
      }

      function shortcut(asOf: string, scheduledDate: string) {
        return getCreditCardRecurrenceStatementShortcut(
          everydayCard,
          asOf,
          storage.purchases.toArray,
          scheduledDate,
        );
      }

      const future = shortcut(beforeClosing, closingDate);
      const newlyOpen = shortcut(closingDate, closingDate);
      if (
        future.status !== "future" ||
        future.closingDate !== "2028-03-30" ||
        newlyOpen.status !== "available" ||
        newlyOpen.month !== "2028-03"
      ) {
        throw new Error(
          "A recurrence identifies the future closing month and can open its statement once the cycle starts.",
        );
      }
      if (
        shortcut(afterClosing, closingDate).status !== "available" ||
        shortcut(afterClosing, "2028-01-25").status !== "unavailable"
      ) {
        throw new Error(
          "The recurrence shortcut must use the same available earlier cycles as the statement browser.",
        );
      }
    },
  );
}
