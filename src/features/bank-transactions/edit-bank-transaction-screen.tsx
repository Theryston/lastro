import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, Text } from "react-native";

import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { EditBankRecurrenceDebitDate } from "../bank-recurrences/edit-bank-recurrence-debit-date";
import type {
  BankTransaction,
  BankTransactionInput,
  OrdinaryBankTransactionRecord,
} from "./bank-transaction";
import {
  getBankTransactionCollection,
  updateBankTransaction,
} from "./bank-transaction-collection";
import {
  createBankTransactionEditDraft,
  getSelectedAccount,
  reviewBankTransaction,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";
import { BankTransactionForm } from "./bank-transaction-form";
import {
  BankTransactionPage,
  BankTransactionReview,
} from "./bank-transaction-panels";
import { useBankTransactions } from "./use-bank-transactions";

function EditBankTransactionForm({
  transaction,
  accounts,
  returnToDetail,
}: {
  transaction: BankTransaction & OrdinaryBankTransactionRecord;
  accounts: readonly BankAccount[];
  returnToDetail: () => void;
}) {
  const [draft, setDraft] = useState(() =>
    createBankTransactionEditDraft(transaction),
  );
  const [errors, setErrors] = useState<BankTransactionFieldErrors>({});
  const [reviewed, setReviewed] = useState<BankTransactionInput>();
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saving = useRef(false);

  const goBack = useCallback(() => {
    if (saving.current) return;

    if (reviewed) {
      setReviewed(undefined);
    } else {
      Keyboard.dismiss();
      returnToDetail();
    }
  }, [reviewed, returnToDetail]);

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
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  function reviewChanges() {
    const result = reviewBankTransaction(
      transaction.direction,
      draft,
      accounts,
    );
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }

    Keyboard.dismiss();
    setSaveError(false);
    setReviewed(result.transaction);
  }

  async function confirmChanges(changes: BankTransactionInput) {
    if (saving.current) return;

    saving.current = true;
    setIsSaving(true);
    setSaveError(false);

    try {
      const collection = await getBankTransactionCollection();
      await updateBankTransaction(collection, transaction.id, changes);
    } catch (error: unknown) {
      console.error("Lastro could not update the bank transaction.", error);
      saving.current = false;
      setIsSaving(false);
      setSaveError(true);
      return;
    }

    returnToDetail();
  }

  if (reviewed) {
    const account = getSelectedAccount(accounts, reviewed.accountId);

    return (
      <BankTransactionReview
        transaction={reviewed}
        accountName={
          account
            ? getBankAccountName(account, accounts)
            : "Account unavailable"
        }
        isSaving={isSaving}
        saveError={saveError}
        onBack={goBack}
        onConfirm={() => void confirmChanges(reviewed)}
      />
    );
  }

  return (
    <BankTransactionPage title="Edit transaction" onBack={goBack}>
      <BankTransactionForm
        direction={transaction.direction}
        accounts={accounts}
        draft={draft}
        errors={errors}
        onChange={changeField}
        onReview={reviewChanges}
      />
    </BankTransactionPage>
  );
}

export default function EditBankTransactionScreen() {
  const router = useRouter();
  const { transactionId } = useLocalSearchParams<{ transactionId: string }>();
  const state = useBankTransactions();
  const accounts = useBankAccounts();
  const transaction =
    state.status === "ready"
      ? state.transactions.find(({ id }) => id === transactionId)
      : undefined;

  const returnToDetail = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({
        pathname: "/bank-transactions/[transactionId]",
        params: { transactionId },
      });
    }
  }, [router, transactionId]);

  if (transaction?.recurrenceCharge) {
    return (
      <EditBankRecurrenceDebitDate
        key={transaction.id}
        transactionId={transaction.id}
        movementDate={transaction.movementDate}
        returnToDetail={returnToDetail}
      />
    );
  }

  if (
    transaction &&
    !transaction.statementPayment &&
    accounts.status === "ready"
  ) {
    return (
      <EditBankTransactionForm
        key={transaction.id}
        transaction={transaction}
        accounts={accounts.accounts}
        returnToDetail={returnToDetail}
      />
    );
  }

  const status = state.status === "ready" ? accounts.status : state.status;

  return (
    <BankTransactionPage title="Edit transaction" onBack={returnToDetail}>
      <Text
        accessibilityLiveRegion="polite"
        className="font-body text-body text-muted"
      >
        {
          {
            loading: "Loading transaction…",
            failed: "Could not load the transaction.",
            ready: "This transaction could not be found.",
          }[status]
        }
      </Text>
    </BankTransactionPage>
  );
}
