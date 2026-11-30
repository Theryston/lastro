import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { getExpenseCategoryLabel } from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import {
  dateFromLocalKey,
  formatDateOnly,
  getLocalDateKey,
} from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import { getCreditCardStatementForDate } from "./credit-card-statement";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

export default function CreditCardPurchaseDetailScreen() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const router = useRouter();
  const purchases = useCreditCardPurchases();
  const cards = useCreditCards();
  const purchase =
    purchases.status === "ready"
      ? purchases.purchases.find(({ id }) => id === purchaseId)
      : undefined;
  const savedCards = cards.status === "ready" ? cards.cards : undefined;
  const card = purchase && savedCards?.find(({ id }) => id === purchase.cardId);
  const status = purchase ? cards.status : purchases.status;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <TransactionPage
      title={purchase?.description ?? "Purchase details"}
      onBack={goBack}
    >
      {purchase && card && savedCards ? (
        <>
          <TransactionSummary
            label="Purchase amount"
            amountLabel={formatCreditCardAmount(purchase.amountInCents)}
          />
          <TransactionFields
            rows={[
              { label: "Card", value: getCreditCardName(card, savedCards) },
              {
                label: "Category",
                value: getExpenseCategoryLabel(purchase.category),
              },
              {
                label: "Purchase date",
                value: formatDateOnly(purchase.purchaseDate),
              },
            ]}
          />
          <Button
            label="View purchase statement"
            onPress={() => {
              const { closingDate } = getCreditCardStatementForDate(
                card,
                dateFromLocalKey(purchase.purchaseDate),
              );
              router.push({
                pathname: "/statement/[cardId]",
                params: {
                  cardId: card.id,
                  month: getLocalDateKey(closingDate).slice(0, 7),
                },
              });
            }}
          />
        </>
      ) : (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {
            {
              loading: "Loading purchase…",
              failed: "Could not load the purchase.",
              ready: purchase
                ? "This credit card could not be found."
                : "This purchase could not be found.",
            }[status]
          }
        </Text>
      )}
    </TransactionPage>
  );
}
