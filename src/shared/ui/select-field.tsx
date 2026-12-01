import type { ReactNode } from "react";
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

export function SelectTrigger({
  label,
  placeholder,
  selectedLabel,
  selectedIcon,
  open,
  disabled = false,
  presentation = "inline",
  onPress,
}: {
  label: string;
  placeholder: string;
  selectedLabel?: string;
  selectedIcon?: ReactNode;
  open: boolean;
  disabled?: boolean;
  presentation?: "inline" | "dialog";
  onPress: () => void;
}) {
  const displayLabel = selectedLabel ?? placeholder;
  const opensDialog = presentation === "dialog";

  return (
    <>
      <Text className="font-strong text-caption text-ink">{label}</Text>
      <Pressable
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: displayLabel }}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={onPress}
        className={`min-h-11 flex-row items-center justify-between gap-2 rounded-field border border-line bg-surface px-3 py-2 ${opensDialog ? "active:opacity-75" : ""}`}
      >
        <View className="shrink flex-row items-center gap-2">
          {selectedIcon}
          <Text
            className={`shrink font-body text-body ${selectedLabel === undefined ? "text-muted" : "text-ink"}`}
          >
            {displayLabel}
          </Text>
        </View>
        {(!disabled || opensDialog) && (
          <Image
            accessible={false}
            source={require("./assets/chevron-right.png")}
            tintColor={colors.muted}
            className={open && !opensDialog ? "-rotate-90" : "rotate-90"}
          />
        )}
      </Pressable>
    </>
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

  return (
    <View className="gap-1.5">
      <SelectTrigger
        label={label}
        placeholder={placeholder}
        selectedLabel={selectedOption?.label}
        open={open}
        disabled={disabled}
        onPress={onToggle}
      />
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
