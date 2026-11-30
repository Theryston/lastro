import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import {
  getLocalDateKey,
  isLocalDateOnOrAfter,
} from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import type { BankRecurrenceInput } from "./bank-recurrence";
import {
  getBankRecurrenceCollection,
  registerBankRecurrence,
} from "./bank-recurrence-collection";
import {
  createBankRecurrenceDraft,
  reviewBankRecurrence,
  type BankRecurrenceDraft,
  type BankRecurrenceFieldErrors,
} from "./bank-recurrence-entry";
import { BankRecurrenceForm } from "./bank-recurrence-form";
import {
  BankRecurrenceMessage,
  BankRecurrenceSummary,
  getBankRecurrenceTermFields,
} from "./bank-recurrence-panels";
import { getBankRecurrenceHref } from "./bank-recurrence-routes";

type ReviewedRecurrence = { id: string; recurrence: BankRecurrenceInput };

export function AddBankRecurrence({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const accounts = useBankAccounts();
  const [draft, setDraft] = useState(createBankRecurrenceDraft);
  const [errors, setErrors] = useState<BankRecurrenceFieldErrors>({});
  const [reviewed, setReviewed] = useState<ReviewedRecurrence>();
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);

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

  function changeField(field: keyof BankRecurrenceDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function review() {
    if (accounts.status !== "ready") return;

    const result = reviewBankRecurrence(draft, accounts.accounts);
    if (!result.recurrence) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    setSaveError(false);
    setReviewed({ id: randomUUID(), recurrence: result.recurrence });
  }

  async function save({ id, recurrence }: ReviewedRecurrence) {
    if (saving.current) return;
    const today = getLocalDateKey();
    if (!isLocalDateOnOrAfter(recurrence.firstScheduledDate, today)) {
      setErrors({ date: "The first charge date must be today or later." });
      setReviewed(undefined);
      return;
    }
    saving.current = true;
    setIsSaving(true);
    setSaveError(false);

    try {
      await registerBankRecurrence(
        await getBankRecurrenceCollection(),
        id,
        recurrence,
        today,
      );
      router.replace(getBankRecurrenceHref(id));
    } catch (error: unknown) {
      console.error("Lastro could not save the fixed cost.", error);
      setSaveError(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  const account =
    accounts.status === "ready" && reviewed
      ? accounts.accounts.find(({ id }) => id === reviewed.recurrence.accountId)
      : undefined;

  if (reviewed && account && accounts.status === "ready") {
    return (
      <TransactionPage
        key="review"
        title="Review fixed cost"
        onBack={goBack}
        backDisabled={isSaving}
      >
        <BankRecurrenceSummary
          amountInCents={reviewed.recurrence.amountInCents}
        />
        <TransactionFields
          rows={getBankRecurrenceTermFields(
            reviewed.recurrence,
            getBankAccountName(account, accounts.accounts),
          )}
        />
        {saveError && (
          <Text
            accessibilityRole="alert"
            className="font-body text-body text-negative"
          >
            Could not save the fixed cost. Try again.
          </Text>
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
    <TransactionPage key="form" title="Fixed cost" onBack={goBack}>
      {accounts.status === "ready" && accounts.accounts.length ? (
        <BankRecurrenceForm
          accounts={accounts.accounts}
          draft={draft}
          errors={errors}
          onChange={changeField}
          onReview={review}
        />
      ) : (
        <Card>
          <View className="gap-3">
            <BankRecurrenceMessage>
              {
                {
                  loading: "Loading bank accounts…",
                  failed: "Could not load bank accounts.",
                  ready: "Add a bank account to create a fixed cost.",
                }[accounts.status]
              }
            </BankRecurrenceMessage>
            {accounts.status === "ready" && (
              <Button
                label="Add account"
                onPress={() =>
                  router.push({
                    pathname: "/add-account",
                    params: { returnTo: "transaction" },
                  })
                }
              />
            )}
          </View>
        </Card>
      )}
    </TransactionPage>
  );
}
