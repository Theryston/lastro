import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import {
  expenseCategoryOptions,
  getExpenseCategoryLabel,
} from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import {
  formatDateOnly,
  formatLocalMonth,
  getLocalDateKey,
} from "../../shared/ui/local-date";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionIdentityFields } from "../../shared/ui/transaction-identity-fields";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import type { CreditCardPurchaseInput } from "./credit-card-purchase";
import {
  getCreditCardPurchaseCollection,
  saveCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  getSelectedCreditCard,
  reviewCreditCardPurchase,
  type CreditCardPurchaseDraft,
  type CreditCardPurchaseErrors,
} from "./credit-card-purchase-entry";
import { useCreditCards } from "./use-credit-cards";

type ReviewedPurchase = {
  purchase: CreditCardPurchaseInput;
  cardName: string;
  closingDate: Date;
};

type Stage =
  { kind: "form" } | (ReviewedPurchase & { kind: "review" | "confirmation" });

type ChoiceField = "category" | "cardId";

const cardMessages = {
  loading: "Loading credit cards…",
  failed: "Could not load credit cards.",
  ready: "No credit cards yet.",
};

export function AddCreditCardPurchase({
  draft,
  onChange,
  paymentMethod,
  onCancel,
  onDone,
}: {
  draft: CreditCardPurchaseDraft;
  onChange: (field: keyof CreditCardPurchaseDraft, value: string) => void;
  paymentMethod: ReactNode;
  onCancel: () => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const cards = useCreditCards();
  const savedCards = cards.status === "ready" ? cards.cards : [];
  const [id] = useState(randomUUID);
  const [stage, setStage] = useState<Stage>({ kind: "form" });
  const [openField, setOpenField] = useState<ChoiceField>();
  const [errors, setErrors] = useState<CreditCardPurchaseErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveStatus = useRef<"idle" | "saving" | "saved">("idle");

  const goBack = useCallback(() => {
    if (saveStatus.current === "saving") return;

    if (stage.kind === "review") setStage({ kind: "form" });
    else if (stage.kind === "confirmation") onDone();
    else onCancel();
  }, [stage.kind, onCancel, onDone]);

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

  function changeField(field: keyof CreditCardPurchaseDraft, value: string) {
    onChange(field, value);
    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
      ...(field === "cardId" ? { date: undefined } : {}),
    }));
  }

  function toggleOptions(field: ChoiceField) {
    Keyboard.dismiss();
    setOpenField((current) => (current === field ? undefined : field));
  }

  function selectOption(field: ChoiceField, value: string) {
    changeField(field, value);
    setOpenField(undefined);
  }

  function reviewPurchase() {
    const result = reviewCreditCardPurchase(draft, savedCards, new Date());
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    setOpenField(undefined);
    setSaveError(false);
    setStage({
      kind: "review",
      purchase: result.purchase,
      cardName: getCreditCardName(result.card, savedCards),
      closingDate: result.closingDate,
    });
  }

  async function confirmPurchase(reviewed: ReviewedPurchase) {
    if (saveStatus.current !== "idle") return;

    saveStatus.current = "saving";
    setIsSaving(true);
    setSaveError(false);

    try {
      const purchases = await getCreditCardPurchaseCollection();
      await saveCreditCardPurchase(purchases, { id, ...reviewed.purchase });
      saveStatus.current = "saved";
      setStage({ ...reviewed, kind: "confirmation" });
    } catch (error: unknown) {
      console.error("Lastro could not save the credit card purchase.", error);
      saveStatus.current = "idle";
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  }

  if (stage.kind === "form") {
    const selectedCard = getSelectedCreditCard(savedCards, draft.cardId);

    return (
      <TransactionPage title="One-off expense" onBack={goBack}>
        <View className="gap-4">
          <TransactionIdentityFields
            draft={draft}
            errors={errors}
            onChange={changeField}
          />
          <SelectField
            label="Category"
            placeholder="Select a category"
            options={expenseCategoryOptions}
            value={draft.category}
            open={openField === "category"}
            onToggle={() => toggleOptions("category")}
            onSelect={(value) => selectOption("category", value)}
            error={errors.category}
          />
          {paymentMethod}
          <SelectField
            label="Card"
            placeholder="Select a credit card"
            options={savedCards.map((card) => ({
              value: card.id,
              label: getCreditCardName(card, savedCards),
            }))}
            value={selectedCard?.id ?? ""}
            open={openField === "cardId"}
            disabled={savedCards.length <= 1}
            onToggle={() => toggleOptions("cardId")}
            onSelect={(value) => selectOption("cardId", value)}
            error={errors.cardId}
          />
          {savedCards.length === 0 && (
            <View className="gap-2">
              <Text
                accessibilityLiveRegion="polite"
                className="font-body text-body text-muted"
              >
                {cardMessages[cards.status]}
              </Text>
              {cards.status === "ready" && (
                <Button
                  label="Add credit card"
                  variant="secondary"
                  onPress={() => {
                    Keyboard.dismiss();
                    setOpenField(undefined);
                    router.push({
                      pathname: "/add-credit-card",
                      params: { returnTo: "purchase" },
                    });
                  }}
                />
              )}
            </View>
          )}
          <View className="gap-1.5">
            <TextField
              label="Purchase date"
              value={draft.date}
              onChangeText={(value) => changeField("date", value)}
              placeholder="DD/MM/YYYY"
              returnKeyType="done"
            />
            <FieldError message={errors.date} />
          </View>
          <Button
            label="Review"
            disabled={savedCards.length === 0}
            onPress={reviewPurchase}
          />
        </View>
      </TransactionPage>
    );
  }

  const { purchase, cardName, closingDate } = stage;
  const confirmed = stage.kind === "confirmation";
  const rows = [
    { label: "Category", value: getExpenseCategoryLabel(purchase.category) },
    { label: "Credit card", value: cardName },
    { label: "Purchase date", value: formatDateOnly(purchase.purchaseDate) },
    { label: "Statement", value: formatLocalMonth(closingDate) },
  ];
  if (!confirmed)
    rows.unshift({ label: "Description", value: purchase.description });

  return (
    <TransactionPage
      title={confirmed ? "Purchase recorded" : "Review purchase"}
      onBack={goBack}
      backDisabled={isSaving}
    >
      <TransactionSummary
        label={confirmed ? purchase.description : "Credit card purchase"}
        amountLabel={formatCreditCardAmount(purchase.amountInCents)}
        confirmed={confirmed}
      />
      <TransactionFields rows={rows} />
      {confirmed ? (
        <>
          <Button
            label="View statement"
            onPress={() =>
              router.push({
                pathname: "/statement/[cardId]",
                params: {
                  cardId: purchase.cardId,
                  month: getLocalDateKey(closingDate).slice(0, 7),
                },
              })
            }
          />
          <Button
            label="View purchase"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: "/credit-card-purchases/[purchaseId]",
                params: { purchaseId: id },
              })
            }
          />
        </>
      ) : (
        <>
          {saveError && (
            <FieldError message="Could not save the purchase. Try again." />
          )}
          <Button
            label={isSaving ? "Saving purchase…" : "Confirm"}
            disabled={isSaving}
            onPress={() => void confirmPurchase(stage)}
          />
        </>
      )}
    </TransactionPage>
  );
}
