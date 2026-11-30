import { Image, Pressable, Text, View } from "react-native";

import colors from "./colors.json";

export function FieldError({ message }: { message?: string }) {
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

export function SelectField({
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
            source={require("./assets/chevron-right.png")}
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
