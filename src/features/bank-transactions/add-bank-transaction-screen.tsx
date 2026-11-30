import { randomUUID } from "expo-crypto";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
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
import {
  ExpensePaymentMethodField,
  type ExpensePaymentMethod,
} from "../../shared/ui/expense-payment-method";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { AddCreditCardPurchase } from "../credit-cards/add-credit-card-purchase";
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
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";
import { BankTransactionForm } from "./bank-transaction-form";
import {
  BankTransactionFields,
  BankTransactionPage,
  BankTransactionReview,
  BankTransactionSummary,
} from "./bank-transaction-panels";
import { useBankTransactions } from "./use-bank-transactions";

type ReviewedTransaction = {
  id: string;
  transaction: BankTransactionInput;
};

type Stage =
  | { kind: "choose" }
  | { kind: "form"; direction: BankTransactionDirection }
  | (ReviewedTransaction & { kind: "review" })
  | { kind: "confirmation"; id: string };

const transactionChoices = [
  {
    direction: "debit",
    section: "Expenses",
    icon: "↗",
    description: "Record a one-off credit card or bank account expense.",
  },
  {
    direction: "credit",
    section: "Income",
    icon: "↙",
    description: "Record money received in a bank account.",
  },
] as const;

function BankTransactionConfirmation({
  transactionId,
  accounts,
  onBack,
}: {
  transactionId: string;
  accounts: readonly BankAccount[];
  onBack: () => void;
}) {
  const router = useRouter();
  const history = useBankTransactions();
  const transaction =
    history.status === "ready"
      ? history.transactions.find(({ id }) => id === transactionId)
      : undefined;

  if (!transaction) {
    return (
      <BankTransactionPage title="Transaction recorded" onBack={onBack}>
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {
            {
              loading: "Loading transaction…",
              failed: "Could not load the transaction.",
              ready: "This transaction could not be found.",
            }[history.status]
          }
        </Text>
      </BankTransactionPage>
    );
  }

  const account = accounts.find(({ id }) => id === transaction.accountId);
  return (
    <BankTransactionPage
      title={
        transaction.direction === "credit"
          ? "Transfer recorded"
          : "Expense recorded"
      }
      onBack={onBack}
    >
      <BankTransactionSummary
        label={transaction.description}
        amountInCents={getSignedAmountInCents(transaction)}
        confirmed
      />
      <BankTransactionFields
        transaction={transaction}
        accountName={
          account
            ? getBankAccountName(account, accounts)
            : "Account unavailable"
        }
        includeDescription={false}
      />
      <Button
        label="View account"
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
      <Button
        label="View transaction"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: "/bank-transactions/[transactionId]",
            params: { transactionId, source: "confirmation" },
          })
        }
      />
    </BankTransactionPage>
  );
}

export default function AddTransactionScreen() {
  const router = useRouter();
  const { registeredCardId } = useLocalSearchParams<{
    registeredCardId?: string;
  }>();
  const accounts = useBankAccounts();
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [draft, setDraft] = useState(() => ({
    ...createBankTransactionDraft(),
    cardId: "",
  }));
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("bank-account");
  const [errors, setErrors] = useState<BankTransactionFieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveStatus = useRef<"idle" | "saving" | "saved">("idle");
  const isCreditCardExpense =
    stage.kind === "form" &&
    stage.direction === "debit" &&
    paymentMethod === "credit-card";

  const closeEntry = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  const returnToChoices = useCallback(() => {
    Keyboard.dismiss();
    setStage({ kind: "choose" });
  }, []);

  const goBack = useCallback(() => {
    if (saveStatus.current === "saving") return;

    if (stage.kind === "review") {
      setStage({ kind: "form", direction: stage.transaction.direction });
    } else if (stage.kind === "form") returnToChoices();
    else closeEntry();
  }, [closeEntry, returnToChoices, stage]);

  useFocusEffect(
    useCallback(() => {
      if (registeredCardId) {
        if (isCreditCardExpense) {
          setDraft((previous) => ({ ...previous, cardId: registeredCardId }));
        }
        router.setParams({ registeredCardId: undefined });
      }
      if (isCreditCardExpense) return;

      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          goBack();
          return true;
        },
      );
      return () => subscription.remove();
    }, [goBack, isCreditCardExpense, registeredCardId, router]),
  );

  function startTransaction(direction: BankTransactionDirection) {
    setDraft({ ...createBankTransactionDraft(), cardId: "" });
    setPaymentMethod("bank-account");
    setErrors({});
    setStage({ kind: "form", direction });
  }

  function changeField(field: keyof typeof draft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function changePaymentMethod(method: ExpensePaymentMethod) {
    if (method === paymentMethod) return;
    Keyboard.dismiss();
    setErrors({});
    setPaymentMethod(method);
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
      setStage({ kind: "confirmation", id: reviewed.id });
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
        {transactionChoices.map(({ direction, section, icon, description }) => (
          <View key={direction} className="gap-2">
            <Text
              accessibilityRole="header"
              className="font-emphasis text-section text-ink"
            >
              {section}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={getTransactionTypeLabel(direction)}
              accessibilityHint={description}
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
                  <View className="flex-1 gap-1">
                    <Text className="font-emphasis text-body text-ink">
                      {getTransactionTypeLabel(direction)}
                    </Text>
                    <Text className="font-body text-caption text-muted">
                      {description}
                    </Text>
                  </View>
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
    const paymentMethodField = direction === "debit" && (
      <ExpensePaymentMethodField
        value={paymentMethod}
        onChange={changePaymentMethod}
      />
    );

    if (isCreditCardExpense) {
      return (
        <AddCreditCardPurchase
          draft={draft}
          onChange={changeField}
          paymentMethod={paymentMethodField}
          onCancel={returnToChoices}
          onDone={closeEntry}
        />
      );
    }

    const hasAccounts =
      accounts.status === "ready" && accounts.accounts.length > 0;
    return (
      <BankTransactionPage
        key="form"
        title={getTransactionTypeLabel(direction)}
        onBack={goBack}
      >
        {!hasAccounts && paymentMethodField}
        {hasAccounts ? (
          <BankTransactionForm
            direction={direction}
            accounts={accounts.accounts}
            draft={draft}
            errors={errors}
            onChange={changeField}
            onReview={() => reviewTransaction(direction)}
            paymentMethod={paymentMethodField}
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

  if (stage.kind === "confirmation") {
    return (
      <BankTransactionConfirmation
        key="confirmation"
        transactionId={stage.id}
        accounts={accounts.status === "ready" ? accounts.accounts : []}
        onBack={goBack}
      />
    );
  }

  const { transaction } = stage;
  const account =
    accounts.status === "ready"
      ? accounts.accounts.find(({ id }) => id === transaction.accountId)
      : undefined;
  const accountName =
    account && accounts.status === "ready"
      ? getBankAccountName(account, accounts.accounts)
      : "Account unavailable";

  return (
    <BankTransactionReview
      transaction={transaction}
      accountName={accountName}
      isSaving={isSaving}
      saveError={saveError}
      onBack={goBack}
      onConfirm={() => void confirmTransaction(stage)}
    />
  );
}
