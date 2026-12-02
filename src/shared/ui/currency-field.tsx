import { View } from "react-native";
import { createNumberMask, formatWithMask } from "react-native-mask-input";

import { parsePositiveBrlAmountInCents } from "../finance/parse-brl-amount";
import { FieldError } from "./select-field";
import { TextField } from "./text-field";

const brlMask = createNumberMask({
  delimiter: ".",
  separator: ",",
  precision: 2,
});

function formatCents(amountInCents: number | undefined) {
  if (!amountInCents) return "";

  return formatWithMask({
    text: String(amountInCents).padStart(3, "0"),
    mask: brlMask,
  }).masked;
}

export function CurrencyField({
  label,
  value,
  error,
  editable = true,
  onChangeText,
}: {
  label: string;
  value: string;
  error?: string;
  editable?: boolean;
  onChangeText: (value: string) => void;
}) {
  function changeAmount(text: string) {
    const input = text.trim();
    if (input.startsWith("R$")) {
      const pastedAmount = parsePositiveBrlAmountInCents(input.slice(2));
      if (pastedAmount !== undefined) onChangeText(formatCents(pastedAmount));
      return;
    }
    if (!/^\d*(?:\.\d+)*(?:,\d*)?$/.test(input)) return;

    const amountInCents = Number(input.replace(/\D/g, ""));
    if (Number.isSafeInteger(amountInCents)) {
      onChangeText(formatCents(amountInCents));
    }
  }

  return (
    <View className="gap-1.5">
      <TextField
        label={label}
        placeholder="0,00"
        inputMode="numeric"
        value={formatCents(parsePositiveBrlAmountInCents(value))}
        onChangeText={changeAmount}
        editable={editable}
      />
      <FieldError message={error} />
    </View>
  );
}
