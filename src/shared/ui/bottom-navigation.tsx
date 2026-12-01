import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "./button";
import colors from "./colors.json";

type BottomNavigationProps = BottomTabBarProps & {
  onAdd: () => void;
};

export function BottomNavigation({
  state,
  descriptors,
  navigation,
  insets,
  onAdd,
}: BottomNavigationProps) {
  return (
    <View
      className="border-t border-line bg-surface"
      style={{
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <View className="min-h-[75px] flex-row items-center py-2">
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.title ?? route.name;
          const selected = state.index === index;

          function onPress() {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });

            if (!selected && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          }

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={onPress}
              onLongPress={() =>
                navigation.emit({ type: "tabLongPress", target: route.key })
              }
              className="min-h-12 flex-1 items-center justify-center gap-1 px-1 active:opacity-75"
            >
              <View className="h-[26px] w-12 items-center justify-center">
                {selected && (
                  <View
                    className="absolute inset-0 rounded-pill bg-mint"
                    pointerEvents="none"
                  />
                )}
                {options.tabBarIcon?.({
                  focused: selected,
                  color: selected ? colors.positive : colors.muted,
                  size: 19,
                })}
              </View>
              <Text
                className={`text-center text-tab ${selected ? "font-emphasis text-positive" : "font-body text-muted"}`}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
        <View className="w-[28%] max-w-28 items-center">
          <Button
            label="Add transaction"
            variant="icon"
            onPress={onAdd}
            icon={
              <Image accessible={false} source={require("./assets/add.png")} />
            }
          />
        </View>
      </View>
    </View>
  );
}
