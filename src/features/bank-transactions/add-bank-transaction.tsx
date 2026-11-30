import { randomUUID } from "expo-crypto";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import {
  getSignedAmountInCents,
  getTransactionTypeLabel,
  type BankTransactionDirection,
  type BankTransactionInput,
} from "./bank-transaction";
import { registerBankTransaction } from "./bank-transaction-collection";
import {
  reviewBankTransaction,
  type BankTransactionDraft,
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
  | { kind: "form" }
  | (ReviewedTransaction & { kind: "review" })
  | { kind: "confirmation"; id: string };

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

export function AddBankTransaction({
  direction,
  draft,
  onChange,
  paymentMethod,
  onCancel,
  onDone,
}: {
  direction: BankTransactionDirection;
  draft: BankTransactionDraft;
  onChange: (field: keyof BankTransactionDraft, value: string) => void;
  paymentMethod?: ReactNode;
  onCancel: () => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const accounts = useBankAccounts();
  const [stage, setStage] = useState<Stage>({ kind: "form" });
  const [errors, setErrors] = useState<BankTransactionFieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saveStatus = useRef<"idle" | "saving" | "saved">("idle");

  const goBack = useCallback(() => {
    if (saveStatus.current === "saving") return;

    if (stage.kind === "review") setStage({ kind: "form" });
    else if (stage.kind === "confirmation") onDone();
    else onCancel();
  }, [onCancel, onDone, stage.kind]);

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

  function changeField(field: keyof BankTransactionDraft, value: string) {
    onChange(field, value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function reviewTransaction() {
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

  if (stage.kind === "form") {
    const hasAccounts =
      accounts.status === "ready" && accounts.accounts.length > 0;
    return (
      <BankTransactionPage
        key="form"
        title={getTransactionTypeLabel(direction)}
        onBack={goBack}
      >
        {!hasAccounts && paymentMethod}
        {hasAccounts ? (
          <BankTransactionForm
            direction={direction}
            accounts={accounts.accounts}
            draft={draft}
            errors={errors}
            onChange={changeField}
            onReview={reviewTransaction}
            paymentMethod={paymentMethod}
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
