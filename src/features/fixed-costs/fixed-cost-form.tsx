import { useState, type ReactNode } from "react";
import { Keyboard, Text, View } from "react-native";

import { expenseCategoryOptions } from "../../shared/finance/expense-category";
import { parseLocalDateInput } from "../../shared/finance/local-date";
import {
  isRecurrenceFrequency,
  recurrenceFrequencyOptions,
} from "../../shared/finance/recurrence-calendar";
import type { TransactionDraft } from "../../shared/finance/transaction-draft";
import { Button } from "../../shared/ui/button";
import type { ExpensePaymentMethod } from "../../shared/ui/expense-payment-method";
import { formatDateOnly } from "../../shared/ui/local-date";
import { SelectField } from "../../shared/ui/select-field";
import {
  TransactionDateField,
  TransactionIdentityFields,
} from "../../shared/ui/transaction-form-fields";
import { CategoryField } from "../categories/category-field";

type FixedCostFormDraft = TransactionDraft & { frequency: string };
type ChoiceField = "source" | "category" | "frequency";
const repeatIntervals = {
  weekly: "week",
  monthly: "month",
  annual: "year",
};

export function FixedCostForm({
  draft,
  errors,
  method,
  paymentMethod,
  source,
  onChange,
  onReview,
}: {
  draft: FixedCostFormDraft;
  errors: Partial<Record<keyof FixedCostFormDraft, string>>;
  method: ExpensePaymentMethod;
  paymentMethod: ReactNode;
  source: {
    label: string;
    placeholder: string;
    options: { value: string; label: string }[];
    value: string;
    error?: string;
    onSelect: (value: string) => void;
  };
  onChange: (field: keyof FixedCostFormDraft, value: string) => void;
  onReview: () => void;
}) {
  const [openField, setOpenField] = useState<ChoiceField>();
  const firstDate = parseLocalDateInput(draft.date);

  function toggleOptions(field: ChoiceField) {
    Keyboard.dismiss();
    setOpenField((current) => (current === field ? undefined : field));
  }

  function selectOption(field: ChoiceField, value: string) {
    if (field === "source") source.onSelect(value);
    else onChange(field, value);
    setOpenField(undefined);
  }

  return (
    <View className="gap-4">
      <TransactionIdentityFields
        draft={draft}
        errors={errors}
        onChange={onChange}
      />
      {method === "bank-account" ? (
        <CategoryField
          value={draft.category || undefined}
          error={errors.category}
          onSelect={(value) => onChange("category", value ?? "")}
        />
      ) : (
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
      )}
      {paymentMethod}
      <SelectField
        label={source.label}
        placeholder={source.placeholder}
        options={source.options}
        value={source.value}
        open={openField === "source"}
        disabled={source.options.length === 1}
        error={source.error}
        onToggle={() => toggleOptions("source")}
        onSelect={(value) => selectOption("source", value)}
      />
      <SelectField
        label="Repeat"
        placeholder="Select a frequency"
        options={recurrenceFrequencyOptions}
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
      {firstDate && !errors.date && isRecurrenceFrequency(draft.frequency) && (
        <Text className="font-body text-caption text-muted">
          Repeats every {repeatIntervals[draft.frequency]} from{" "}
          {formatDateOnly(firstDate)}.
        </Text>
      )}
      <Button label="Review fixed cost" onPress={onReview} />
    </View>
  );
}
