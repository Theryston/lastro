import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text } from "react-native";

type ButtonProps = Omit<
  ComponentProps<typeof Pressable>,
  "children" | "className" | "accessibilityLabel" | "accessibilityRole"
> &
  (
    | {
        label: string;
        variant?: "primary" | "secondary" | "destructive" | "destructiveText";
        icon?: never;
      }
    | { label: string; variant: "compact" | "icon"; icon: ReactNode }
  );

export function Button({
  label,
  variant = "primary",
  icon,
  ...pressableProps
}: ButtonProps) {
  const appearance = {
    primary: "min-h-11 rounded-field bg-lime px-4 py-3",
    secondary: "min-h-11 rounded-field border border-line bg-surface px-4 py-3",
    destructive: "min-h-11 rounded-field bg-negative px-4 py-3",
    destructiveText: "min-h-11 px-4 py-3",
    compact: "min-h-9 flex-row gap-1 rounded-field px-2",
    icon: "size-12 rounded-card bg-lime",
  }[variant];

  const labelAppearance = {
    primary: "font-strong text-forest",
    secondary: "font-strong text-forest",
    destructive: "font-strong text-surface",
    destructiveText: "font-strong text-negative",
    compact: "font-emphasis text-positive",
    icon: "",
  }[variant];

  return (
    <Pressable
      {...pressableProps}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`items-center justify-center active:opacity-75 disabled:opacity-50 ${appearance}`}
    >
      {icon}
      {variant !== "icon" && (
        <Text className={`text-center text-body ${labelAppearance}`}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
