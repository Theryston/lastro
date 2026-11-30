import type { ComponentProps } from "react";
import { Text, TextInput, View } from "react-native";

import colors from "./colors.json";

type TextFieldProps = Omit<ComponentProps<typeof TextInput>, "className"> & {
  label: string;
};

export function TextField({ label, ...props }: TextFieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="font-strong text-caption text-ink">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        className="min-h-11 rounded-field border border-line bg-surface px-3 py-2 font-body text-body text-ink focus:border-positive"
      />
    </View>
  );
}
