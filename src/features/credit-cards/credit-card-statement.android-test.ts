import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import {
  createCreditCardRecurrenceCollection,
  registerCreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { processDueCreditCardRecurrences } from "../credit-card-recurrences/credit-card-recurrence-posting";
import { createCreditCardCollection } from "./credit-card-collection";
import {
  createCreditCardPurchaseCollection,
  saveCreditCardPurchase,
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
      ]);
    },
  };
}

export function testCreditCardStatementForecastReopen() {
  const today = "2028-02-28";
  const closingDate = "2028-02-29";
  const afterClosing = "2028-03-01";
  const terms = { category: "other", frequency: "monthly" } as const;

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
          firstScheduledDate: closingDate,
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
        forecastOnly.forecast.charges[0]?.scheduledDate !== closingDate ||
        forecastOnly.forecast.charges[0]?.recurrenceId !== "music" ||
        forecastOnly.nextMonth !== undefined
      ) {
        throw new Error(
          "A forecast-only statement must include only its card's charges through the effective closing date.",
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

      await saveCreditCardPurchase(storage.purchases, {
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
        posted.purchases.length !== 2 ||
        !posted.purchases.some(
          ({ recurrenceCharge }) => recurrenceCharge?.recurrenceId === "music",
        ) ||
        posted.forecast.charges.length !== 0 ||
        posted.totalInCents !== 21_000n ||
        posted.forecast.estimatedClosingTotalInCents !== 21_000n
      ) {
        throw new Error(
          "A closing-day charge must appear once as posted and leave the estimate unchanged.",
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

      const future = shortcut(closingDate, afterClosing);
      const newlyOpen = shortcut(afterClosing, afterClosing);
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
