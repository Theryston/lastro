import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { FieldError } from "../../shared/ui/select-field";
import {
  TransactionDateField,
  TransactionIdentityFields,
} from "../../shared/ui/transaction-form-fields";
import { TransactionPage } from "../../shared/ui/transaction-panels";
import { CategoryField } from "../categories/category-field";
import type { CreditCard } from "./credit-card";
import {
  getCreditCardPurchaseCollection,
  updateOneOffCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  createCreditCardPurchaseEditDraft,
  purchaseDateLabel,
  reviewCreditCardPurchase,
  type CreditCardPurchaseErrors,
} from "./credit-card-purchase-entry";
import type { OneOffCreditCardPurchase } from "./credit-card-purchase";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

function EditCreditCardPurchaseForm({
  purchase,
  card,
  returnToDetail,
}: {
  purchase: OneOffCreditCardPurchase;
  card: CreditCard;
  returnToDetail: () => void;
}) {
  const [initialDraft] = useState(() =>
    createCreditCardPurchaseEditDraft(purchase),
  );
  const [draft, setDraft] = useState(initialDraft);
  const [errors, setErrors] = useState<CreditCardPurchaseErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const saving = useRef(false);

  const goBack = useCallback(() => {
    if (saving.current) return;
    Keyboard.dismiss();
    returnToDetail();
  }, [returnToDetail]);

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

  function changeField(
    field: "amount" | "description" | "category" | "date",
    value: string,
  ) {
    if (saving.current) return;
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setSaveFailed(false);
  }

  async function saveChanges() {
    if (saving.current) return;
    const result = reviewCreditCardPurchase(draft, [card], new Date());
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    saving.current = true;
    setIsSaving(true);
    setSaveFailed(false);

    const { amountInCents, description, category, purchaseDate } =
      result.purchase;
    try {
      const purchases = await getCreditCardPurchaseCollection();
      await updateOneOffCreditCardPurchase(purchases, purchase.id, {
        amountInCents,
        description,
        purchaseDate,
        ...(draft.category !== initialDraft.category ? { category } : {}),
      });
    } catch (error: unknown) {
      console.error("Lastro could not update the credit card purchase.", error);
      saving.current = false;
      setIsSaving(false);
      setSaveFailed(true);
      return;
    }

    returnToDetail();
  }

  return (
    <TransactionPage onBack={goBack} backDisabled={isSaving}>
      <View className="gap-4" pointerEvents={isSaving ? "none" : "auto"}>
        <TransactionIdentityFields
          draft={draft}
          errors={errors}
          onChange={changeField}
        />
        <CategoryField
          value={draft.category || undefined}
          onSelect={(value) => changeField("category", value ?? "")}
          disabled={isSaving}
        />
        <TransactionDateField
          label={purchaseDateLabel}
          value={draft.date}
          error={errors.date}
          disabled={isSaving}
          onChange={(value) => changeField("date", value)}
        />
      </View>
      <FieldError
        message={
          saveFailed ? "Could not save the transaction. Try again." : undefined
        }
      />
      <Button
        label={isSaving ? "Saving changes…" : "Save changes"}
        disabled={isSaving}
        onPress={() => void saveChanges()}
      />
    </TransactionPage>
  );
}

export default function EditCreditCardPurchaseScreen() {
  const router = useRouter();
  const { purchaseId } = useLocalSearchParams<{ purchaseId: string }>();
  const purchases = useCreditCardPurchases();
  const cards = useCreditCards();
  const purchase =
    purchases.status === "ready"
      ? purchases.purchases.find(({ id }) => id === purchaseId)
      : undefined;
  const card =
    purchase && cards.status === "ready"
      ? cards.cards.find(({ id }) => id === purchase.cardId)
      : undefined;

  const returnToDetail = useCallback(() => {
    if (router.canGoBack()) router.back();
    else
      router.replace({
        pathname: "/credit-card-purchases/[purchaseId]",
        params: { purchaseId },
      });
  }, [router, purchaseId]);

  if (purchase && !purchase.recurrenceCharge && card) {
    return (
      <EditCreditCardPurchaseForm
        key={purchase.id}
        purchase={purchase}
        card={card}
        returnToDetail={returnToDetail}
      />
    );
  }

  const status = purchase ? cards.status : purchases.status;

  return (
    <TransactionPage onBack={returnToDetail}>
      <Text
        accessibilityLiveRegion="polite"
        className="font-body text-body text-muted"
      >
        {
          {
            loading: "Loading transaction…",
            failed: "Could not load the transaction.",
            ready: "This transaction is unavailable for editing.",
          }[status]
        }
      </Text>
    </TransactionPage>
  );
}
