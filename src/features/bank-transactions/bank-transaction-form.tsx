import { useState, type ReactNode } from "react";
import { Keyboard, View } from "react-native";

import { expenseCategoryOptions } from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import { FieldError, SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { TransactionIdentityFields } from "../../shared/ui/transaction-identity-fields";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import {
  getTransactionCategoryLabel,
  type BankTransactionDirection,
} from "./bank-transaction";
import {
  bankTransactionEntryLabels,
  getSelectedAccount,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";

type ChoiceField = "category" | "accountId";

export function BankTransactionForm({
  direction,
  accounts,
  draft,
  errors,
  onChange,
  onReview,
  paymentMethod,
}: {
  direction: BankTransactionDirection;
  accounts: readonly BankAccount[];
  draft: BankTransactionDraft;
  errors: BankTransactionFieldErrors;
  onChange: (field: keyof BankTransactionDraft, value: string) => void;
  onReview: () => void;
  paymentMethod?: ReactNode;
}) {
  const [openField, setOpenField] = useState<ChoiceField>();
  const labels = bankTransactionEntryLabels[direction];
  const selectedAccount = getSelectedAccount(accounts, draft.accountId);
  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: getBankAccountName(account, accounts),
  }));

  function toggleOptions(field: ChoiceField) {
    Keyboard.dismiss();
    setOpenField((current) => (current === field ? undefined : field));
  }

  function selectOption(field: ChoiceField, value: string) {
    onChange(field, value);
    setOpenField(undefined);
  }

  return (
    <View className="gap-4">
      <TransactionIdentityFields
        draft={draft}
        errors={errors}
        onChange={onChange}
      />
      {direction === "credit" ? (
        <TextField
          label="Category"
          value={getTransactionCategoryLabel("transfers")}
          editable={false}
        />
      ) : (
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
      )}
      {paymentMethod}
      <SelectField
        label={labels.account}
        placeholder="Select an account"
        options={accountOptions}
        value={selectedAccount?.id ?? ""}
        open={openField === "accountId"}
        disabled={accounts.length <= 1}
        onToggle={() => toggleOptions("accountId")}
        onSelect={(value) => selectOption("accountId", value)}
        error={errors.accountId}
      />
      <View className="gap-1.5">
        <TextField
          label={labels.date}
          value={draft.date}
          onChangeText={(value) => onChange("date", value)}
          placeholder="DD/MM/YYYY"
          returnKeyType="done"
        />
        <FieldError message={errors.date} />
      </View>
      <Button label="Review" onPress={onReview} />
    </View>
  );
}
