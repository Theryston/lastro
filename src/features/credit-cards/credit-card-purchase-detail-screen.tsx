import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { CategoryField } from "../categories/category-field";
import { CategoryValue } from "../categories/category-value";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import {
  getCreditCardPurchaseCollection,
  updateOneOffCreditCardPurchaseCategory,
} from "./credit-card-purchase-collection";
import type { OneOffCreditCardPurchase } from "./credit-card-purchase";
import { getCreditCardStatementForDate } from "./credit-card-statement";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

export default function CreditCardPurchaseDetailScreen() {
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const router = useRouter();
  const purchases = useCreditCardPurchases();
  const cards = useCreditCards();
  const [editingCategory, setEditingCategory] = useState(false);
  const purchase =
    purchases.status === "ready"
      ? purchases.purchases.find(({ id }) => id === purchaseId)
      : undefined;
  const savedCards = cards.status === "ready" ? cards.cards : undefined;
  const card = purchase && savedCards?.find(({ id }) => id === purchase.cardId);
  const status = purchase ? cards.status : purchases.status;
  const closeEditor = useCallback(() => setEditingCategory(false), []);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  if (purchase && !purchase.recurrenceCharge && editingCategory) {
    return <EditPurchaseCategory purchase={purchase} onDone={closeEditor} />;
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
            onPress={() => {
              const { month } = getCreditCardStatementForDate(
                card,
                purchase.purchaseDate,
              );
              router.push({
                pathname: "/statement/[cardId]",
                params: { cardId: card.id, month },
              });
            }}
          />
          {!purchase.recurrenceCharge && (
            <Button
              label="Edit category"
              variant="secondary"
              onPress={() => setEditingCategory(true)}
            />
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

function EditPurchaseCategory({
  purchase,
  onDone,
}: {
  purchase: OneOffCreditCardPurchase;
  onDone: () => void;
}) {
  const [category, setCategory] = useState(purchase.category);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const saving = useRef(false);

  const goBack = useCallback(() => {
    if (!saving.current) onDone();
  }, [onDone]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          goBack();
          return true;
        },
      );
      return () => subscription.remove();
    }, [goBack]),
  );

  async function saveChanges() {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setSaveError(undefined);

    try {
      await updateOneOffCreditCardPurchaseCategory(
        await getCreditCardPurchaseCollection(),
        purchase.id,
        category,
      );
      onDone();
    } catch (error: unknown) {
      console.error("Lastro could not update the purchase category.", error);
      setSaveError("Could not save the category. Try again.");
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <TransactionPage
      title="Edit category"
      onBack={goBack}
      backDisabled={isSaving}
    >
      <Card>
        <View pointerEvents={isSaving ? "none" : "auto"}>
          <CategoryField
            value={category}
            onSelect={(value) => {
              setCategory(value);
              setSaveError(undefined);
            }}
            error={saveError}
          />
        </View>
      </Card>
      <Button
        label={isSaving ? "Saving changes…" : "Save changes"}
        disabled={isSaving}
        onPress={() => void saveChanges()}
      />
    </TransactionPage>
  );
}
