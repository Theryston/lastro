import { Image, Pressable, Text, View } from "react-native";

import colors from "../../shared/ui/colors.json";
import type { Category } from "./category";
import { CategoryIcon } from "./category-icon";

const chevron = require("../../shared/ui/assets/chevron-right.png");

export function CategoryRow({
  category,
  selected,
  onPress,
}: {
  category?: Category;
  selected?: boolean;
  onPress: () => void;
}) {
  const isSelection = selected !== undefined;
  return (
    <Pressable
      accessibilityRole={isSelection ? "radio" : "button"}
      accessibilityState={isSelection ? { checked: selected } : undefined}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 active:opacity-75"
    >
      <View className="size-[38px] items-center justify-center rounded-field bg-mint">
        <CategoryIcon icon={category?.icon} />
      </View>
      <Text className="flex-1 font-emphasis text-body text-ink">
        {category?.name ?? "No category"}
      </Text>
      {selected && (
        <Text
          accessible={false}
          className="font-emphasis text-section text-positive"
        >
          ✓
        </Text>
      )}
      {!isSelection && (
        <Image accessible={false} source={chevron} tintColor={colors.muted} />
      )}
    </Pressable>
  );
}
