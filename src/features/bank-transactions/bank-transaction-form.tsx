import { useState } from "react";
import { Image, Keyboard, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import colors from "../../shared/ui/colors.json";
import { TextField } from "../../shared/ui/text-field";
import {
  getBankAccountName,
  type BankAccount,
} from "../bank-accounts/bank-account";
import {
  bankExpenseCategories,
  getTransactionCategoryLabel,
  type BankTransactionDirection,
} from "./bank-transaction";
import {
  bankTransactionEntryLabels,
  getSelectedAccount,
  type BankTransactionDraft,
  type BankTransactionFieldErrors,
} from "./bank-transaction-entry";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      className="font-body text-body text-negative"
    >
      {message}
    </Text>
  );
}

function SelectField({
  label,
  placeholder,
  options,
  value,
  open,
  disabled = false,
  onToggle,
  onSelect,
  error,
}: {
  label: string;
  placeholder: string;
  options: readonly { value: string; label: string }[];
  value: string;
  open: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onSelect: (value: string) => void;
  error?: string;
}) {
  const selectedOption = options.find((option) => option.value === value);
  const displayLabel = selectedOption?.label ?? placeholder;

  return (
    <View className="gap-1.5">
      <Text className="font-strong text-caption text-ink">{label}</Text>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: displayLabel }}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={onToggle}
        className="min-h-11 flex-row items-center justify-between gap-2 rounded-field border border-line bg-surface px-3 py-2"
      >
        <Text
          className={`shrink font-body text-body ${selectedOption ? "text-ink" : "text-muted"}`}
        >
          {displayLabel}
        </Text>
        {!disabled && (
          <Image
            accessible={false}
            source={require("../../shared/ui/assets/chevron-right.png")}
            tintColor={colors.muted}
            className={open ? "-rotate-90" : "rotate-90"}
          />
        )}
      </Pressable>
      {open && !disabled && (
        <View className="rounded-field border border-line bg-surface p-1">
          {options.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === option.value }}
              onPress={() => onSelect(option.value)}
              className={`min-h-11 justify-center rounded-field px-2 py-2 active:opacity-75 ${value === option.value ? "bg-mint" : ""}`}
            >
              <Text className="font-body text-body text-ink">
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <FieldError message={error} />
    </View>
  );
}

const expenseCategoryOptions = bankExpenseCategories.map((category) => ({
  value: category,
  label: getTransactionCategoryLabel(category),
}));

type ChoiceField = "category" | "accountId";

export function BankTransactionForm({
  direction,
  accounts,
  draft,
  errors,
  onChange,
  onReview,
}: {
  direction: BankTransactionDirection;
  accounts: readonly BankAccount[];
  draft: BankTransactionDraft;
  errors: BankTransactionFieldErrors;
  onChange: (field: keyof BankTransactionDraft, value: string) => void;
  onReview: () => void;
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
      <View className="gap-1.5">
        <TextField
          label="Value (R$)"
          value={draft.amount}
          onChangeText={(value) => onChange("amount", value)}
          placeholder="0,00"
          keyboardType="decimal-pad"
        />
        <FieldError message={errors.amount} />
      </View>
      <View className="gap-1.5">
        <TextField
          label="Description"
          value={draft.description}
          onChangeText={(value) => onChange("description", value)}
          placeholder="Enter a description"
          autoCapitalize="sentences"
        />
        <FieldError message={errors.description} />
      </View>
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
