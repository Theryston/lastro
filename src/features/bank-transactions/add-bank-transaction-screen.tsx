import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  Text,
  View,
} from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import {
  getSignedAmountInCents,
  getTransactionTypeLabel,
  type BankTransactionDirection,
  type BankTransactionInput,
} from "./bank-transaction";
import { registerBankTransaction } from "./bank-transaction-collection";
import {
  createBankTransactionDraft,
  reviewBankTransaction,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";
import { BankTransactionForm } from "./bank-transaction-form";
import {
  BankTransactionFields,
  BankTransactionPage,
  BankTransactionSummary,
} from "./bank-transaction-panels";

type ReviewedTransaction = {
  id: string;
  transaction: BankTransactionInput;
};

type Stage =
  | { kind: "choose" }
  | { kind: "form"; direction: BankTransactionDirection }
  | (ReviewedTransaction & { kind: "review" | "confirmation" });

const transactionChoices = [
  { direction: "credit", section: "Income", icon: "↙" },
  { direction: "debit", section: "Expenses", icon: "↗" },
] as const;

export default function AddBankTransactionScreen() {
  const router = useRouter();
  const accounts = useBankAccounts();
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [draft, setDraft] = useState(createBankTransactionDraft);
  const [errors, setErrors] = useState<BankTransactionFieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveStatus = useRef<"idle" | "saving" | "saved">("idle");

  const goBack = useCallback(() => {
    if (saveStatus.current === "saving") return;

    if (stage.kind === "review") {
      setStage({ kind: "form", direction: stage.transaction.direction });
    } else if (stage.kind === "form") {
      Keyboard.dismiss();
      setStage({ kind: "choose" });
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, [router, stage]);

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

  function startTransaction(direction: BankTransactionDirection) {
    setDraft(createBankTransactionDraft());
    setErrors({});
    setStage({ kind: "form", direction });
  }

  function changeField(field: keyof BankTransactionDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function reviewTransaction(direction: BankTransactionDirection) {
    if (accounts.status !== "ready") return;

    const result = reviewBankTransaction(direction, draft, accounts.accounts);
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    setSaveError(false);
    setStage({
      kind: "review",
      id: randomUUID(),
      transaction: result.transaction,
    });
  }

  async function confirmTransaction(reviewed: ReviewedTransaction) {
    if (saveStatus.current !== "idle") return;

    saveStatus.current = "saving";
    setIsSaving(true);
    setSaveError(false);

    try {
      await registerBankTransaction(reviewed.id, reviewed.transaction);
      saveStatus.current = "saved";
      setStage({ ...reviewed, kind: "confirmation" });
    } catch (error: unknown) {
      console.error("Lastro could not save the bank transaction.", error);
      saveStatus.current = "idle";
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  }

  if (stage.kind === "choose") {
    return (
      <BankTransactionPage key="choose" title="Add transaction" onBack={goBack}>
        {transactionChoices.map(({ direction, section, icon }) => (
          <View key={direction} className="gap-2">
            <Text
              accessibilityRole="header"
              className="font-emphasis text-section text-ink"
            >
              {section}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => startTransaction(direction)}
              className="active:opacity-75"
            >
              <Card>
                <View className="flex-row items-center gap-3">
                  <View
                    importantForAccessibility="no-hide-descendants"
                    className="size-[38px] items-center justify-center rounded-field bg-mint"
                  >
                    <Text className="font-emphasis text-section text-positive">
                      {icon}
                    </Text>
                  </View>
                  <Text className="flex-1 font-emphasis text-body text-ink">
                    {getTransactionTypeLabel(direction)}
                  </Text>
                  <Image
                    accessible={false}
                    source={require("../../shared/ui/assets/chevron-right.png")}
                    tintColor={colors.positive}
                  />
                </View>
              </Card>
            </Pressable>
          </View>
        ))}
      </BankTransactionPage>
    );
  }

  if (stage.kind === "form") {
    const { direction } = stage;
    return (
      <BankTransactionPage
        key="form"
        title={getTransactionTypeLabel(direction)}
        onBack={goBack}
      >
        {accounts.status === "ready" && accounts.accounts.length > 0 ? (
          <BankTransactionForm
            direction={direction}
            accounts={accounts.accounts}
            draft={draft}
            errors={errors}
            onChange={changeField}
            onReview={() => reviewTransaction(direction)}
          />
        ) : (
          <Card>
            <View className="gap-3">
              <Text
                accessibilityLiveRegion="polite"
                className="font-body text-body text-muted"
              >
                {
                  {
                    loading: "Loading accounts…",
                    failed: "Could not load bank accounts.",
                    ready: "Add a bank account to record this transaction.",
                  }[accounts.status]
                }
              </Text>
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
      </BankTransactionPage>
    );
  }

  const { transaction } = stage;
  const amountInCents = getSignedAmountInCents(transaction);

  if (stage.kind === "confirmation") {
    return (
      <BankTransactionPage
        key="confirmation"
        title={
          transaction.direction === "credit"
            ? "Transfer recorded"
            : "Expense recorded"
        }
        onBack={goBack}
      >
        <BankTransactionSummary
          label={transaction.description}
          amountInCents={amountInCents}
        />
        <Button
          label="View transaction"
          onPress={() =>
            router.push({
              pathname: "/bank-transactions/[transactionId]",
              params: { transactionId: stage.id, source: "confirmation" },
            })
          }
        />
        <Button
          label="View account"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: "/bank-accounts/[accountId]",
              params: {
                accountId: transaction.accountId,
                month: transaction.movementDate.slice(0, 7),
              },
            })
          }
        />
      </BankTransactionPage>
    );
  }

  const account =
    accounts.status === "ready"
      ? accounts.accounts.find(({ id }) => id === transaction.accountId)
      : undefined;
  const accountName =
    account && accounts.status === "ready"
      ? getBankAccountName(account, accounts.accounts)
      : "Account unavailable";

  return (
    <BankTransactionPage
      key="review"
      title="Review transaction"
      onBack={goBack}
      backDisabled={isSaving}
    >
      <BankTransactionSummary
        label={getTransactionTypeLabel(transaction.direction)}
        amountInCents={amountInCents}
      />
      <BankTransactionFields
        transaction={transaction}
        accountName={accountName}
      />
      {saveError && (
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-negative"
        >
          Could not save the transaction. Try again.
        </Text>
      )}
      <Button
        label={isSaving ? "Saving transaction…" : "Confirm"}
        disabled={isSaving}
        onPress={() => void confirmTransaction(stage)}
      />
    </BankTransactionPage>
  );
}
