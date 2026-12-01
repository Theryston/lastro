import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import {
  formatDateOnly,
  formatDateOnlyMonth,
} from "../../shared/ui/local-date";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import {
  TransactionDateField,
  TransactionIdentityFields,
} from "../../shared/ui/transaction-form-fields";
import {
  TransactionFields,
  TransactionPage,
  TransactionSummary,
} from "../../shared/ui/transaction-panels";
import type { CategoryId } from "../categories/category";
import { CategoryField } from "../categories/category-field";
import { CategoryValue } from "../categories/category-value";
import { formatCreditCardAmount, getCreditCardNames } from "./credit-card";
import type { CreditCardPurchaseInput } from "./credit-card-purchase";
import {
  getCreditCardPurchaseCollection,
  saveOneOffCreditCardPurchase,
} from "./credit-card-purchase-collection";
import {
  getSelectedCreditCard,
  purchaseDateLabel,
  reviewCreditCardPurchase,
  type CreditCardPurchaseDraft,
  type CreditCardPurchaseErrors,
} from "./credit-card-purchase-entry";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

type ReviewedPurchase = {
  purchase: CreditCardPurchaseInput;
  cardName: string;
  closingDate: string;
  statementMonth: string;
};

type Stage =
  { kind: "form" } | (ReviewedPurchase & { kind: "review" | "confirmation" });

const cardMessages = {
  loading: "Loading credit cards…",
  failed: "Could not load credit cards.",
  ready: "No credit cards yet.",
};

function RecordedPurchaseCategory({
  purchaseId,
  initialCategory,
}: {
  purchaseId: string;
  initialCategory?: CategoryId;
}) {
  const state = useCreditCardPurchases();
  const savedPurchase =
    state.status === "ready"
      ? state.purchases.find(({ id }) => id === purchaseId)
      : undefined;

  return (
    <CategoryValue
      categoryId={savedPurchase ? savedPurchase.category : initialCategory}
    />
  );
}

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
  const namesByCard = getCreditCardNames(savedCards);
  const [id] = useState(randomUUID);
  const [stage, setStage] = useState<Stage>({ kind: "form" });
  const [cardOptionsOpen, setCardOptionsOpen] = useState(false);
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
    }));
  }

  function reviewPurchase() {
    const result = reviewCreditCardPurchase(draft, savedCards, new Date());
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    setCardOptionsOpen(false);
    setSaveError(false);
    setStage({
      kind: "review",
      purchase: result.purchase,
      cardName: namesByCard.get(result.card.id) ?? result.card.name,
      closingDate: result.closingDate,
      statementMonth: result.statementMonth,
    });
  }

  async function confirmPurchase(reviewed: ReviewedPurchase) {
    if (saveStatus.current !== "idle") return;

    saveStatus.current = "saving";
    setIsSaving(true);
    setSaveError(false);

    try {
      const purchases = await getCreditCardPurchaseCollection();
      await saveOneOffCreditCardPurchase(purchases, {
        id,
        ...reviewed.purchase,
      });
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
          <CategoryField
            value={draft.category || undefined}
            onSelect={(value) => changeField("category", value ?? "")}
          />
          {paymentMethod}
          <SelectField
            label="Card"
            placeholder="Select a credit card"
            options={savedCards.map((card) => ({
              value: card.id,
              label: namesByCard.get(card.id) ?? card.name,
            }))}
            value={selectedCard?.id ?? ""}
            open={cardOptionsOpen}
            disabled={savedCards.length <= 1}
            onToggle={() => {
              Keyboard.dismiss();
              setCardOptionsOpen((open) => !open);
            }}
            onSelect={(value) => {
              changeField("cardId", value);
              setCardOptionsOpen(false);
            }}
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
                    setCardOptionsOpen(false);
                    router.push({
                      pathname: "/add-credit-card",
                      params: { returnTo: "purchase" },
                    });
                  }}
                />
              )}
            </View>
          )}
          <TransactionDateField
            label={purchaseDateLabel}
            value={draft.date}
            error={errors.date}
            onChange={(value) => changeField("date", value)}
          />
          <Button
            label="Review"
            disabled={savedCards.length === 0}
            onPress={reviewPurchase}
          />
        </View>
      </TransactionPage>
    );
  }

  const { purchase, cardName, closingDate, statementMonth } = stage;
  const confirmed = stage.kind === "confirmation";
  const rows = [
    {
      label: "Category",
      value: confirmed ? (
        <RecordedPurchaseCategory
          purchaseId={id}
          initialCategory={purchase.category}
        />
      ) : (
        <CategoryValue categoryId={purchase.category} />
      ),
    },
    { label: "Credit card", value: cardName },
    { label: purchaseDateLabel, value: formatDateOnly(purchase.purchaseDate) },
    { label: "Statement", value: formatDateOnlyMonth(closingDate) },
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
                  month: statementMonth,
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
