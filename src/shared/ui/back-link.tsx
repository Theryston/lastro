import { Image, Pressable, Text } from "react-native";

import colors from "./colors.json";

export function BackLink({
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-1 self-start active:opacity-75 disabled:opacity-50"
    >
      <Image
        accessible={false}
        source={require("./assets/chevron-right.png")}
        tintColor={colors.positive}
        className="rotate-180"
      />
      <Text className="font-emphasis text-body text-positive">{label}</Text>
    </Pressable>
  );
}
