import { useState } from "react";
import { Keyboard, Text, View } from "react-native";

import { expenseCategoryOptions } from "../../shared/finance/expense-category";
import { parseLocalDateInput } from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import { formatDateOnly } from "../../shared/ui/local-date";
import { SelectField } from "../../shared/ui/select-field";
import {
  TransactionDateField,
  TransactionIdentityFields,
} from "../../shared/ui/transaction-form-fields";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import { getSelectedAccount } from "../bank-transactions/bank-transaction-entry";
import {
  bankRecurrenceFrequencyOptions,
  isBankRecurrenceFrequency,
} from "./bank-recurrence";
import type {
  BankRecurrenceDraft,
  BankRecurrenceFieldErrors,
} from "./bank-recurrence-entry";

type ChoiceField = "accountId" | "category" | "frequency";
const repeatIntervals = {
  weekly: "week",
  monthly: "month",
  annual: "year",
};

export function BankRecurrenceForm({
  accounts,
  draft,
  errors,
  onChange,
  onReview,
}: {
  accounts: readonly BankAccount[];
  draft: BankRecurrenceDraft;
  errors: BankRecurrenceFieldErrors;
  onChange: (field: keyof BankRecurrenceDraft, value: string) => void;
  onReview: () => void;
}) {
  const [openField, setOpenField] = useState<ChoiceField>();
  const selectedAccount = getSelectedAccount(accounts, draft.accountId);
  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: getBankAccountName(account, accounts),
  }));
  const firstDate = parseLocalDateInput(draft.date);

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
      <SelectField
        label="Category"
        placeholder="Select a category"
        options={expenseCategoryOptions}
        value={draft.category}
        open={openField === "category"}
        error={errors.category}
        onToggle={() => toggleOptions("category")}
        onSelect={(value) => selectOption("category", value)}
      />
      <SelectField
        label="Source account"
        placeholder="Select a source account"
        options={accountOptions}
        value={selectedAccount?.id ?? ""}
        open={openField === "accountId"}
        disabled={accountOptions.length === 1}
        error={errors.accountId}
        onToggle={() => toggleOptions("accountId")}
        onSelect={(value) => selectOption("accountId", value)}
      />
      <SelectField
        label="Repeat"
        placeholder="Select a frequency"
        options={bankRecurrenceFrequencyOptions}
        value={draft.frequency}
        open={openField === "frequency"}
        error={errors.frequency}
        onToggle={() => toggleOptions("frequency")}
        onSelect={(value) => selectOption("frequency", value)}
      />
      <TransactionDateField
        label="First charge date"
        value={draft.date}
        error={errors.date}
        onChange={(value) => onChange("date", value)}
      />
      {firstDate &&
        !errors.date &&
        isBankRecurrenceFrequency(draft.frequency) && (
          <Text className="font-body text-caption text-muted">
            Repeats every {repeatIntervals[draft.frequency]} from{" "}
            {formatDateOnly(firstDate)}.
          </Text>
        )}
      <Button label="Review fixed cost" onPress={onReview} />
    </View>
  );
}
