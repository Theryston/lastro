import { Pressable, Text, View } from "react-native";

const paymentMethods = [
  { value: "credit-card", label: "Credit card" },
  { value: "bank-account", label: "Bank account" },
] as const;

export type ExpensePaymentMethod = (typeof paymentMethods)[number]["value"];

export function ExpensePaymentMethodField({
  value,
  onChange,
}: {
  value: ExpensePaymentMethod;
  onChange: (value: ExpensePaymentMethod) => void;
}) {
  return (
    <View className="gap-1.5">
      <Text className="font-strong text-caption text-ink">Charged to</Text>
      <View className="flex-row gap-1 rounded-field border border-line bg-surface p-1">
        {paymentMethods.map((method) => (
          <Pressable
            key={method.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: method.value === value }}
            onPress={() => onChange(method.value)}
            className={`min-h-11 flex-1 items-center justify-center rounded-field px-2 py-2 active:opacity-75 ${method.value === value ? "bg-mint" : ""}`}
          >
            <Text className="font-emphasis text-body text-ink">
              {method.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
