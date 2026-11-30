import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text } from "react-native";

type ButtonProps = Omit<
  ComponentProps<typeof Pressable>,
  "children" | "className" | "accessibilityLabel" | "accessibilityRole"
> &
  (
    | { label: string; variant?: "primary" | "secondary"; icon?: never }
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
    compact: "min-h-9 flex-row gap-1 rounded-field px-2",
    icon: "size-12 rounded-card bg-lime",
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
        <Text
          className={
            variant === "compact"
              ? "text-center font-emphasis text-body text-positive"
              : "text-center font-strong text-body text-forest"
          }
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
