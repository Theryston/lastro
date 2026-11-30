import { useRouter } from "expo-router";
import { Tabs, type BottomTabNavigationOptions } from "expo-router/js-tabs";
import { Image, type ImageSourcePropType } from "react-native";

import { BottomNavigation } from "../../shared/ui/bottom-navigation";

function tabIcon(
  source: ImageSourcePropType,
): NonNullable<BottomTabNavigationOptions["tabBarIcon"]> {
  return function TabIcon({ color }) {
    return <Image accessible={false} source={source} tintColor={color} />;
  };
}

export default function TabsLayout() {
  const router = useRouter();

  return (
    <Tabs
      initialRouteName="index"
      backBehavior="initialRoute"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomNavigation
          {...props}
          onAdd={() => router.navigate("/add-transaction")}
        />
      )}
    >
      <Tabs.Screen
        name="statement"
        options={{
          title: "Statement",
          tabBarIcon: tabIcon(require("../../shared/ui/assets/statement.png")),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: "Overview",
          tabBarIcon: tabIcon(require("../../shared/ui/assets/overview.png")),
        }}
      />
      <Tabs.Screen
        name="fixed-costs"
        options={{
          title: "Fixed costs",
          tabBarIcon: tabIcon(
            require("../../shared/ui/assets/fixed-costs.png"),
          ),
        }}
      />
    </Tabs>
  );
}
