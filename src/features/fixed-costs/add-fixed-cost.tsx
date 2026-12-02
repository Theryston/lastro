import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Alert, BackHandler, Keyboard, Text, View } from "react-native";

import { getLocalDateKey } from "../../shared/finance/local-date";
import {
  RecurrenceDateError,
  type RecurrenceDraft,
} from "../../shared/finance/recurrence-terms";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import type { ExpensePaymentMethod } from "../../shared/ui/expense-payment-method";
import { FieldError } from "../../shared/ui/select-field";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import type { BankRecurrenceInput } from "../bank-recurrences/bank-recurrence";
import {
  getBankRecurrenceCollection,
  registerBankRecurrence,
} from "../bank-recurrences/bank-recurrence-collection";
import { reviewBankRecurrence } from "../bank-recurrences/bank-recurrence-entry";
import { getBankRecurrenceHref } from "../bank-recurrences/bank-recurrence-routes";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import type { CreditCardRecurrenceInput } from "../credit-card-recurrences/credit-card-recurrence";
import {
  getCreditCardRecurrenceStorage,
  registerCreditCardRecurrence,
} from "../credit-card-recurrences/credit-card-recurrence-collection";
import { reviewCreditCardRecurrence } from "../credit-card-recurrences/credit-card-recurrence-entry";
import { getCreditCardRecurrenceHref } from "../credit-card-recurrences/credit-card-recurrence-routes";
import { getCreditCardNames } from "../credit-cards/credit-card";
import { getSelectedCreditCard } from "../credit-cards/credit-card-purchase-entry";
import { getCreditCardStatementForDate } from "../credit-cards/credit-card-statement";
import { useCreditCards } from "../credit-cards/use-credit-cards";
import { FixedCostForm } from "./fixed-cost-form";
import { FixedCostSummary, getFixedCostTermFields } from "./fixed-cost-panels";

export type FixedCostDraft = RecurrenceDraft & {
  accountId: string;
  cardId: string;
};

type ReviewedRecurrence = {
  id: string;
  source: { label: string; value: string };
  recurrence: BankRecurrenceInput | CreditCardRecurrenceInput;
};

const sourceMessages = {
  "bank-account": {
    loading: "Loading bank accounts…",
    failed: "Could not load bank accounts.",
    ready: "Add a bank account to create a fixed cost.",
  },
  "credit-card": {
    loading: "Loading credit cards…",
    failed: "Could not load credit cards.",
    ready: "Add a credit card to create a fixed cost.",
  },
};

export function AddFixedCost({
  draft,
  method,
  paymentMethod,
  onChange,
  onCancel,
}: {
  draft: FixedCostDraft;
  method: ExpensePaymentMethod;
  paymentMethod: ReactNode;
  onChange: (field: keyof FixedCostDraft, value: string) => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const accounts = useBankAccounts();
  const cards = useCreditCards();
  const today = getLocalDateKey(useLocalToday());
  const [errors, setErrors] = useState<
    Partial<Record<keyof FixedCostDraft, string>>
  >({});
  const [reviewed, setReviewed] = useState<ReviewedRecurrence>();
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

  const isCard = method === "credit-card";
  const savedAccounts = accounts.status === "ready" ? accounts.accounts : [];
  const savedCards = cards.status === "ready" ? cards.cards : [];
  const selectedCard = isCard
    ? getSelectedCreditCard(savedCards, draft.cardId)
    : undefined;
  const namesByCard = getCreditCardNames(savedCards);
  const source = isCard
    ? {
        label: "Credit card",
        placeholder: "Select a credit card",
        options: savedCards.map((card) => ({
          value: card.id,
          label: namesByCard.get(card.id) ?? card.name,
        })),
        value: selectedCard?.id ?? "",
        error: errors.cardId,
        onSelect: (value: string) => changeField("cardId", value),
      }
    : {
        label: "Source account",
        placeholder: "Select a source account",
        options: savedAccounts.map((account) => ({
          value: account.id,
          label: getBankAccountName(account, savedAccounts),
        })),
        value: getSelectedAccount(savedAccounts, draft.accountId)?.id ?? "",
        error: errors.accountId,
        onSelect: (value: string) => changeField("accountId", value),
      };
  const sourceStatus = isCard ? cards.status : accounts.status;

  const goBack = useCallback(() => {
    if (saving.current) return;
    if (reviewed) setReviewed(undefined);
    else onCancel();
  }, [onCancel, reviewed]);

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

  function changeField(field: keyof FixedCostDraft, value: string) {
    onChange(field, value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function reviewDraft() {
    return isCard
      ? reviewCreditCardRecurrence(draft, savedCards, today)
      : reviewBankRecurrence(draft, savedAccounts);
  }

  function review() {
    const result = reviewDraft();
    const option = source.options.find(({ value }) => value === source.value);
    if (!result.recurrence || !option) {
      setErrors(result.errors ?? {});
      return;
    }

    Keyboard.dismiss();
    setSaveError(false);
    setReviewed({
      id: randomUUID(),
      recurrence: result.recurrence,
      source: { label: source.label, value: option.label },
    });
  }

  function editFirstChargeDate(message: string) {
    setErrors({ date: message });
    setReviewed(undefined);
  }

  async function save({ id, recurrence }: ReviewedRecurrence) {
    if (saving.current) return;
    const today = getLocalDateKey();
    saving.current = true;
    setIsSaving(true);
    setSaveError(false);
    let firstChargeDeferred = false;

    try {
      if ("cardId" in recurrence) {
        const result = await registerCreditCardRecurrence(
          await getCreditCardRecurrenceStorage(),
          id,
          recurrence,
          today,
        );
        firstChargeDeferred = result.status === "first-charge-deferred";
      } else {
        await registerBankRecurrence(
          await getBankRecurrenceCollection(),
          id,
          recurrence,
        );
      }
    } catch (error: unknown) {
      if (error instanceof RecurrenceDateError) {
        editFirstChargeDate(error.message);
      } else {
        console.error("Lastro could not save the fixed cost.", error);
        setSaveError(true);
      }
      return;
    } finally {
      saving.current = false;
      setIsSaving(false);
    }

    router.replace(
      "cardId" in recurrence
        ? getCreditCardRecurrenceHref(id, recurrence.firstScheduledDate)
        : getBankRecurrenceHref(id),
    );
    if (firstChargeDeferred) {
      Alert.alert(
        "Fixed cost saved",
        "The first charge is pending. Lastro will retry automatically.",
      );
    }
  }

  if (reviewed) {
    return (
      <TransactionPage key="review" onBack={goBack} backDisabled={isSaving}>
        <FixedCostSummary amountInCents={reviewed.recurrence.amountInCents} />
        <TransactionFields
          rows={getFixedCostTermFields(reviewed.recurrence, reviewed.source)}
        />
        {saveError && (
          <FieldError message="Could not save the fixed cost. Try again." />
        )}
        <Button
          label={isSaving ? "Saving fixed cost…" : "Save fixed cost"}
          disabled={isSaving}
          onPress={() => void save(reviewed)}
        />
      </TransactionPage>
    );
  }

  return (
    <TransactionPage key="form" onBack={goBack}>
      {source.options.length ? (
        <FixedCostForm
          key={method}
          draft={draft}
          errors={
            errors.date
              ? { ...errors, date: reviewDraft().errors?.date }
              : errors
          }
          paymentMethod={paymentMethod}
          source={source}
          minimumDate={
            selectedCard &&
            getCreditCardStatementForDate(selectedCard, today).firstDate
          }
          onChange={changeField}
          onReview={review}
        />
      ) : (
        <>
          {paymentMethod}
          <Card>
            <View className="gap-3">
              <Text
                accessibilityLiveRegion="polite"
                className="font-body text-body text-muted"
              >
                {sourceMessages[method][sourceStatus]}
              </Text>
              {sourceStatus === "ready" && (
                <Button
                  label={isCard ? "Add credit card" : "Add account"}
                  onPress={() =>
                    isCard
                      ? router.push({
                          pathname: "/add-credit-card",
                          params: { returnTo: "fixed-cost" },
                        })
                      : router.push({
                          pathname: "/add-account",
                          params: { returnTo: "transaction" },
                        })
                  }
                />
              )}
            </View>
          </Card>
        </>
      )}
    </TransactionPage>
  );
}
