import { testCollectionReopen } from "../../shared/persistence/test-collection-reopen.android-test";
import { resolveCategory } from "../categories/category";
import {
  createCategory,
  getCategoryCollectionForPersistence,
} from "../categories/category-collection";
import {
  createCreditCardPurchaseCollection,
  deleteOneOffCreditCardPurchase,
  saveOneOffCreditCardPurchase,
  updateOneOffCreditCardPurchase,
  updateOneOffCreditCardPurchaseCategory,
} from "./credit-card-purchase-collection";
import {
  createCreditCardPurchaseEditDraft,
  reviewCreditCardPurchase,
} from "./credit-card-purchase-entry";
import { getPostedCreditCardPurchases } from "./credit-card-purchase";
import {
  getCreditCardStatement,
  type CreditCardStatementPayment,
} from "./credit-card-statement";
import { getAvailableCreditByCard } from "./credit-card";

export function testCreditCardPurchaseDatabaseReopen() {
  const purchase = {
    id: "purchase-1",
    cardId: "card-2",
    amountInCents: 10_045,
    description: "Weekly groceries",
    category: "groceries",
    purchaseDate: "2026-11-26",
  } as const;

  return testCollectionReopen(
    "lastro-credit-card-purchases-test",
    createCreditCardPurchaseCollection,
    async (purchases) => {
      if (purchases.size !== 0) {
        throw new Error(
          "The credit card purchase collection must start empty.",
        );
      }
      await saveOneOffCreditCardPurchase(purchases, purchase);
      await saveOneOffCreditCardPurchase(purchases, purchase);
    },
    (purchases) => {
      const recovered = purchases.get(purchase.id);
      if (
        purchases.size !== 1 ||
        recovered?.id !== purchase.id ||
        recovered.cardId !== purchase.cardId ||
        recovered.amountInCents !== purchase.amountInCents ||
        recovered.description !== purchase.description ||
        recovered.category !== purchase.category ||
        recovered.purchaseDate !== purchase.purchaseDate
      ) {
        throw new Error(
          "The saved purchase was not recovered after reopening.",
        );
      }
    },
  );
}

export function testCreditCardPurchaseEditAndDeleteReopen() {
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 50_000,
    closingDay: 4,
    dueDay: 15,
    registrationOrder: 1,
  };
  const purchase = {
    id: "groceries",
    cardId: card.id,
    amountInCents: 4_025,
    description: "Groceries",
    category: "groceries",
    purchaseDate: "2028-02-03",
  };
  const otherPurchase = { ...purchase, id: "other-purchase" };
  const today = "2028-02-05";

  return testCollectionReopen(
    "lastro-card-purchase-edits-test",
    (persistence) => {
      const purchases = createCreditCardPurchaseCollection(persistence);
      return {
        purchases,
        preload: () => purchases.preload(),
        async cleanup() {
          await purchases.cleanup();
          await purchases.utils.getCategories().cleanup();
        },
      };
    },
    async ({ purchases }) => {
      await saveOneOffCreditCardPurchase(purchases, purchase);
      await saveOneOffCreditCardPurchase(purchases, otherPurchase);

      const saved = purchases.get(purchase.id);
      if (!saved) throw new Error("The saved purchase was not found.");
      const draft = createCreditCardPurchaseEditDraft(saved);
      if (
        draft.amount !== "40,25" ||
        draft.description !== purchase.description ||
        draft.date !== "03/02/2028" ||
        draft.category !== purchase.category
      ) {
        throw new Error(
          "The edit form must start with the saved purchase fields.",
        );
      }

      const reviewed = reviewCreditCardPurchase(
        {
          ...draft,
          amount: "25,50",
          description: "Train ticket",
          category: "transport",
          date: "04/02/2028",
        },
        [card],
        new Date(2028, 1, 5),
      );
      if ("errors" in reviewed)
        throw new Error("The edited purchase must be valid.");
      const { amountInCents, description, category, purchaseDate } =
        reviewed.purchase;
      await updateOneOffCreditCardPurchase(purchases, purchase.id, {
        amountInCents,
        description,
        category,
        purchaseDate,
      });
    },
    async ({ purchases }) => {
      const records = purchases.toArray;
      const previous = getCreditCardStatement(card, today, records, "2028-02");
      const current = getCreditCardStatement(card, today, records);
      const [edited] = current.purchases;
      if (
        edited?.id !== purchase.id ||
        edited.cardId !== card.id ||
        edited.description !== "Train ticket" ||
        edited.category !== "transport" ||
        edited.purchaseDate !== "2028-02-04" ||
        current.month !== "2028-03" ||
        current.totalInCents !== 2_550n ||
        previous.totalInCents !== 4_025n ||
        previous.purchases[0]?.id !== otherPurchase.id ||
        getAvailableCreditByCard(
          [card],
          getPostedCreditCardPurchases(records),
        ).get(card.id) !== 43_425n
      ) {
        throw new Error(
          "The saved edits must move only the selected purchase and update both statement totals and available credit.",
        );
      }

      await deleteOneOffCreditCardPurchase(purchases, purchase.id);
      await deleteOneOffCreditCardPurchase(purchases, purchase.id);
    },
    ({ purchases }) => {
      const records = purchases.toArray;
      const current = getCreditCardStatement(card, today, records);
      if (
        purchases.has(purchase.id) ||
        records.length !== 1 ||
        records[0]?.id !== otherPurchase.id ||
        current.totalInCents !== 0n ||
        getAvailableCreditByCard(
          [card],
          getPostedCreditCardPurchases(records),
        ).get(card.id) !== 45_975n
      ) {
        throw new Error(
          "Deleting the edited purchase must persist and restore its available credit.",
        );
      }
    },
  );
}

export function testOneOffCreditCardPurchaseCategoriesReopen() {
  const card = {
    id: "everyday-card",
    name: "Everyday",
    limitInCents: 50_000,
    closingDay: 10,
    dueDay: 15,
    registrationOrder: 1,
  };
  const payment: CreditCardStatementPayment = {
    id: "partial-payment",
    accountId: "bank-account",
    direction: "debit",
    description: "Statement payment",
    statementPayment: { cardId: card.id, statementMonth: "2028-02" },
    movementDate: "2028-02-10",
    registrationOrder: 1,
    amountInCents: 1_500,
  };

  return testCollectionReopen(
    "lastro-credit-card-purchase-categories-test",
    (persistence) => {
      const categories = getCategoryCollectionForPersistence(persistence);
      const purchases = createCreditCardPurchaseCollection(persistence);
      return {
        categories,
        purchases,
        async preload() {
          await categories.preload();
          await purchases.preload();
        },
        async cleanup() {
          await purchases.cleanup();
          await categories.cleanup();
        },
      };
    },
    async ({ categories, purchases }) => {
      const created = await createCategory(categories, {
        name: "Coffee shops",
        icon: "cup",
      });
      if (!("category" in created)) throw new Error(created.error);

      const coffee = reviewCreditCardPurchase(
        {
          cardId: card.id,
          amount: "25,00",
          description: "Coffee",
          category: created.category.id,
          date: "09/02/2028",
        },
        [card],
        new Date(2028, 1, 10),
      );
      if ("errors" in coffee) {
        throw new Error("The purchase review must accept custom categories.");
      }
      await saveOneOffCreditCardPurchase(purchases, {
        ...coffee.purchase,
        id: "coffee",
      });

      const bakery = reviewCreditCardPurchase(
        {
          cardId: card.id,
          amount: "15,00",
          description: "Bakery",
          category: "",
          date: "09/02/2028",
        },
        [card],
        new Date(2028, 1, 10),
      );
      if ("errors" in bakery) {
        throw new Error("The purchase review must allow No category.");
      }
      await saveOneOffCreditCardPurchase(purchases, {
        ...bakery.purchase,
        id: "bakery",
      });
    },
    async ({ categories, purchases }) => {
      const coffee = purchases.get("coffee");
      const bakery = purchases.get("bakery");
      const category = resolveCategory(categories.toArray, coffee?.category);
      if (
        !coffee ||
        !bakery ||
        category?.name !== "Coffee shops" ||
        category.icon !== "cup" ||
        bakery.category !== undefined
      ) {
        throw new Error(
          "The categorized and uncategorized purchases were not recovered.",
        );
      }

      await updateOneOffCreditCardPurchaseCategory(
        purchases,
        coffee.id,
        undefined,
      );
      await updateOneOffCreditCardPurchaseCategory(
        purchases,
        bakery.id,
        "groceries",
      );
    },
    ({ categories, purchases }) => {
      const statement = getCreditCardStatement(
        card,
        "2028-02-15",
        purchases.toArray,
        "2028-02",
        [],
        [payment],
      );
      const coffee = statement.purchases.find(({ id }) => id === "coffee");
      const bakery = statement.purchases.find(({ id }) => id === "bakery");
      if (
        !coffee ||
        coffee.category !== undefined ||
        !bakery ||
        resolveCategory(categories.toArray, bakery.category)?.name !==
          "Groceries"
      ) {
        throw new Error("The category corrections were not recovered.");
      }
      if (
        coffee.cardId !== card.id ||
        coffee.amountInCents !== 2_500 ||
        coffee.description !== "Coffee" ||
        coffee.purchaseDate !== "2028-02-09" ||
        bakery.cardId !== card.id ||
        bakery.amountInCents !== 1_500 ||
        bakery.description !== "Bakery" ||
        bakery.purchaseDate !== "2028-02-09" ||
        statement.month !== "2028-02" ||
        statement.totalInCents !== 4_000n ||
        statement.remainingBalanceInCents !== 2_500n ||
        statement.paymentAllocations
          .get(payment.id)
          ?.appliedByMonth.get("2028-02") !== 1_500n
      ) {
        throw new Error(
          "Changing categories affected the purchases or statement payments.",
        );
      }
    },
  );
}
