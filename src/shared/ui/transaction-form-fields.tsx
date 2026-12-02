import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useEffect, useRef, useState } from "react";
import { Keyboard, View } from "react-native";

import {
  formatLocalDateInput,
  getLocalDateKey,
  parseLocalDateInput,
} from "../finance/local-date";
import { CurrencyField } from "./currency-field";
import { FieldError, SelectTrigger } from "./select-field";
import { TextField } from "./text-field";

type Field = "amount" | "description";

export function TransactionIdentityFields({
  draft,
  errors,
  onChange,
}: {
  draft: Record<Field, string>;
  errors: Partial<Record<Field, string>>;
  onChange: (field: Field, value: string) => void;
}) {
  return (
    <>
      <CurrencyField
        label="Value (R$)"
        value={draft.amount}
        error={errors.amount}
        onChangeText={(value) => onChange("amount", value)}
      />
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
    </>
  );
}

export function TransactionDateField({
  label,
  value,
  error,
  minimumDate = "0001-01-01",
  allowFuture = false,
  disabled = false,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  minimumDate?: string;
  allowFuture?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const selectedDate = parseLocalDateInput(value);
  const isShowing = useRef(false);
  const [open, setOpen] = useState(false);
  const [pickerError, setPickerError] = useState<string>();

  useEffect(() => {
    return () => {
      if (isShowing.current) {
        isShowing.current = false;
        void DateTimePickerAndroid.dismiss("date").catch(() => undefined);
      }
    };
  }, []);

  function closePicker() {
    if (!isShowing.current) return false;
    isShowing.current = false;
    setOpen(false);
    return true;
  }

  function showPicker() {
    if (disabled || isShowing.current) return;
    const today = getLocalDateKey();
    const maximumDate = allowFuture ? "9999-12-31" : today;
    const selected = selectedDate ?? today;
    const initialDate =
      selected < minimumDate
        ? minimumDate
        : selected > maximumDate
          ? maximumDate
          : selected;

    Keyboard.dismiss();
    isShowing.current = true;
    setOpen(true);
    setPickerError(undefined);
    DateTimePickerAndroid.open({
      mode: "date",
      value: pickerDate(initialDate),
      minimumDate: pickerDate(minimumDate),
      maximumDate: pickerDate(maximumDate),
      onDismiss: closePicker,
      onValueChange: (_, date) => {
        if (closePicker())
          onChange(formatLocalDateInput(getLocalDateKey(date)));
      },
      onError: () => {
        if (closePicker())
          setPickerError("Could not open the date picker. Try again.");
      },
    });
  }

  return (
    <View className="gap-1.5">
      <SelectTrigger
        label={label}
        selectedLabel={selectedDate ? value : undefined}
        placeholder="Select a date"
        presentation="dialog"
        open={open}
        disabled={disabled}
        onPress={showPicker}
      />
      <FieldError message={pickerError ?? error} />
    </View>
  );
}

function pickerDate(date: string) {
  // Pass a local day to Android so UTC offsets cannot shift the selected date.
  return new Date(`${date}T12:00:00`);
}
