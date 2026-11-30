import { Stack } from "expo-router";

import colors from "../../../shared/ui/colors.json";

export const unstable_settings = { initialRouteName: "index" };

export default function StatementLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
      }}
    />
  );
}
