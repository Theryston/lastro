import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, BackHandler, Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { formatDateOnly } from "../../shared/ui/local-date";
import { FieldError } from "../../shared/ui/select-field";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { CategoryValue } from "../categories/category-value";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import {
  deleteOneOffCreditCardPurchase,
  getCreditCardPurchaseCollection,
} from "./credit-card-purchase-collection";
import { getCreditCardStatementForDate } from "./credit-card-statement";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

export default function CreditCardPurchaseDetailScreen() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const router = useRouter();
  const purchases = useCreditCardPurchases();
  const cards = useCreditCards();
  const [deletionStatus, setDeletionStatus] = useState<
    "idle" | "deleting" | "failed"
  >("idle");
  const deleting = useRef(false);
  const purchase =
    purchases.status === "ready"
      ? purchases.purchases.find(({ id }) => id === purchaseId)
      : undefined;
  const savedCards = cards.status === "ready" ? cards.cards : undefined;
  const card = purchase && savedCards?.find(({ id }) => id === purchase.cardId);
  const status = purchase ? cards.status : purchases.status;
  const month =
    purchase && card
      ? getCreditCardStatementForDate(card, purchase.purchaseDate).month
      : undefined;

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => deleting.current,
      );
      return () => subscription.remove();
    }, []),
  );

  function goBack() {
    if (deleting.current) return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  async function deletePurchase(cardId: string) {
    if (deleting.current) return;
    deleting.current = true;
    setDeletionStatus("deleting");

    try {
      const collection = await getCreditCardPurchaseCollection();
      await deleteOneOffCreditCardPurchase(collection, purchaseId);
    } catch (error: unknown) {
      console.error("Lastro could not delete the credit card purchase.", error);
      deleting.current = false;
      setDeletionStatus("failed");
      return;
    }

    if (router.canGoBack()) router.back();
    else
      router.replace({
        pathname: "/statement/[cardId]/transactions",
        params: { cardId, month },
      });
  }

  function confirmDeletion(cardId: string) {
    Alert.alert(
      "Delete transaction?",
      "This transaction will be permanently removed from your history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void deletePurchase(cardId),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <TransactionPage
      onBack={goBack}
      backDisabled={deletionStatus === "deleting"}
    >
      {deletionStatus === "deleting" ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          Deleting transaction…
        </Text>
      ) : purchase && card && savedCards ? (
        <>
          <TransactionSummary
            label="Purchase amount"
            amountLabel={formatCreditCardAmount(purchase.amountInCents)}
          />
          <TransactionFields
            rows={[
              { label: "Description", value: purchase.description },
              { label: "Card", value: getCreditCardName(card, savedCards) },
              {
                label: "Category",
                value: <CategoryValue categoryId={purchase.category} />,
              },
              {
                label: "Purchase date",
                value: formatDateOnly(purchase.purchaseDate),
              },
            ]}
          />
          <Button
            label="View purchase statement"
            onPress={() =>
              router.push({
                pathname: "/statement/[cardId]",
                params: { cardId: card.id, month },
              })
            }
          />
          {!purchase.recurrenceCharge && (
            <>
              <Button
                label="Edit transaction"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: "/credit-card-purchases/[purchaseId]/edit",
                    params: { purchaseId: purchase.id },
                  })
                }
              />
              <Button
                label="Delete transaction"
                variant="destructiveText"
                onPress={() => confirmDeletion(card.id)}
              />
              <FieldError
                message={
                  deletionStatus === "failed"
                    ? "Could not delete the transaction. Try again."
                    : undefined
                }
              />
            </>
          )}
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
