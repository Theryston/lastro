import { useState, type ReactNode } from "react";
import { Keyboard, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { SelectField } from "../../shared/ui/select-field";
import {
  TransactionDateField,
  TransactionIdentityFields,
} from "../../shared/ui/transaction-form-fields";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { CategoryField } from "../categories/category-field";
import type { BankTransactionDirection } from "./bank-transaction";
import {
  bankTransactionEntryLabels,
  getSelectedAccount,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";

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
  const [isAccountSelectOpen, setIsAccountSelectOpen] = useState(false);
  const labels = bankTransactionEntryLabels[direction];
  const selectedAccount = getSelectedAccount(accounts, draft.accountId);
  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: getBankAccountName(account, accounts),
  }));

  return (
    <View className="gap-4">
      <TransactionIdentityFields
        draft={draft}
        errors={errors}
        onChange={onChange}
      />
      <CategoryField
        value={draft.category || undefined}
        onSelect={(value) => onChange("category", value ?? "")}
        error={errors.category}
      />
      {paymentMethod}
      <SelectField
        label={labels.account}
        placeholder="Select an account"
        options={accountOptions}
        value={selectedAccount?.id ?? ""}
        open={isAccountSelectOpen}
        disabled={accounts.length <= 1}
        onToggle={() => {
          Keyboard.dismiss();
          setIsAccountSelectOpen((open) => !open);
        }}
        onSelect={(value) => {
          onChange("accountId", value);
          setIsAccountSelectOpen(false);
        }}
        error={errors.accountId}
      />
      <TransactionDateField
        label={labels.date}
        value={draft.date}
        error={errors.date}
        onChange={(value) => onChange("date", value)}
      />
      <Button label="Review" onPress={onReview} />
    </View>
  );
}
