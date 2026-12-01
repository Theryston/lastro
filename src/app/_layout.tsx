import "../global.css";

import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { StatusBar, Text, View } from "react-native";

import { getCreditCardRecurrenceStorage } from "../features/credit-card-recurrences/credit-card-recurrence-collection";
import { processDueCreditCardRecurrences } from "../features/credit-card-recurrences/credit-card-recurrence-posting";
import { getLocalDateKey } from "../shared/finance/local-date";
import { getAppPersistence } from "../shared/persistence/local-database";
import colors from "../shared/ui/colors.json";
import { useLocalToday } from "../shared/ui/use-local-today";

if (__DEV__ && process.env.EXPO_PUBLIC_RUN_PERSISTENCE_TEST === "1") {
  void getAppPersistence()
    .catch(() => undefined)
    .then(() => import("../development/persistence-suite.android-test"))
    .then(({ runPersistenceSuite }) => runPersistenceSuite())
    .catch((error: unknown) => {
      console.error("Lastro could not run the persistence test suite.", error);
    });
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [databaseStatus, setDatabaseStatus] = useState<
    "loading" | "ready" | "failed"
  >("loading");
  const today = useLocalToday();

  useEffect(() => {
    void getAppPersistence().then(
      () => setDatabaseStatus("ready"),
      (error: unknown) => {
        console.error("Lastro could not open its database.", error);
        setDatabaseStatus("failed");
      },
    );
  }, []);

  useEffect(() => {
    if (databaseStatus !== "ready") return;
    void getCreditCardRecurrenceStorage()
      .then((storage) =>
        processDueCreditCardRecurrences(storage, getLocalDateKey(today)),
      )
      .catch((error: unknown) => {
        console.error("Lastro could not post scheduled card charges.", error);
      });
  }, [databaseStatus, today]);

  if (databaseStatus === "failed") {
    return (
      <View className="flex-1 items-center justify-center bg-paper p-section">
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-ink"
        >
          Could not open local storage.
        </Text>
      </View>
    );
  }

  if (databaseStatus === "loading" || (!fontsLoaded && !fontError)) {
    return <View className="flex-1 bg-paper" />;
  }

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-account" />
        <Stack.Screen name="add-credit-card" />
        <Stack.Screen name="add-transaction" />
        <Stack.Screen name="bank-accounts/[accountId]" />
        <Stack.Screen name="bank-statement" />
        <Stack.Screen name="bank-recurrences/[recurrenceId]" />
        <Stack.Screen name="bank-recurrences/[recurrenceId]/charges/[scheduledDate]" />
        <Stack.Screen name="bank-transactions/[transactionId]" />
        <Stack.Screen name="bank-transactions/[transactionId]/edit" />
        <Stack.Screen name="credit-card-purchases/[purchaseId]" />
        <Stack.Screen name="credit-card-recurrences/[recurrenceId]" />
        <Stack.Screen name="credit-card-recurrences/[recurrenceId]/charges/[scheduledDate]" />
      </Stack>
    </>
  );
}
