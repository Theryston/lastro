import { Text, View } from "react-native";

import { resolveCategory, type CategoryId } from "./category";
import { CategoryIcon } from "./category-icon";
import { useCategories } from "./category-storage";

export function CategoryValue({ categoryId }: { categoryId?: CategoryId }) {
  const state = useCategories();
  const category =
    state.status === "ready"
      ? resolveCategory(state.items, categoryId)
      : undefined;
  const name =
    category?.name ??
    (categoryId === undefined
      ? "No category"
      : state.status === "loading"
        ? "Loading category…"
        : "Category unavailable");

  return (
    <View className="shrink flex-row items-center gap-1.5">
      {category && <CategoryIcon icon={category.icon} size={16} />}
      <Text className="shrink text-right font-emphasis text-body text-ink">
        {name}
      </Text>
    </View>
  );
}
