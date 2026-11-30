import { View } from "react-native";

import { FieldError } from "./select-field";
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
    </>
  );
}
