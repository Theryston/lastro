import "../global.css";

import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { StatusBar, Text, View } from "react-native";

import { getAppPersistence } from "../shared/persistence/local-database";
import colors from "../shared/ui/colors.json";

if (__DEV__ && process.env.EXPO_PUBLIC_RUN_PERSISTENCE_TEST === "1") {
  void import("../features/bank-transactions/bank-transaction-update.android-test")
    .then(({ testBankTransactionUpdateReopen }) =>
      testBankTransactionUpdateReopen(),
    )
    .then(
      () => console.info("Lastro bank transaction update test passed."),
      (error: unknown) =>
        console.error("Lastro bank transaction update test failed.", error),
    );
  void import("../shared/persistence/local-database.android-test")
    .then(({ testLocalDatabaseReopen }) => testLocalDatabaseReopen())
    .then(
      () => console.info("Lastro persistence test passed."),
      (error: unknown) =>
        console.error("Lastro persistence test failed.", error),
    );
  void import("../features/bank-accounts/bank-account-collection.android-test")
    .then(({ testBankAccountDatabaseReopen }) =>
      testBankAccountDatabaseReopen(),
    )
    .then(
      () => console.info("Lastro bank account persistence test passed."),
      (error: unknown) =>
        console.error("Lastro bank account persistence test failed.", error),
    );
  void import("../features/credit-cards/credit-card-collection.android-test")
    .then(({ testCreditCardDatabaseReopen }) => testCreditCardDatabaseReopen())
    .then(
      () => console.info("Lastro credit card persistence test passed."),
      (error: unknown) =>
        console.error("Lastro credit card persistence test failed.", error),
    );
  void import("../features/credit-cards/credit-card-purchase-collection.android-test")
    .then(({ testCreditCardPurchaseDatabaseReopen }) =>
      testCreditCardPurchaseDatabaseReopen(),
    )
    .then(
      () =>
        console.info("Lastro credit card purchase persistence test passed."),
      (error: unknown) =>
        console.error(
          "Lastro credit card purchase persistence test failed.",
          error,
        ),
    );
  void import("../features/bank-transactions/bank-transaction-deletion.android-test")
    .then(({ testBankTransactionDeletionReopen }) =>
      testBankTransactionDeletionReopen(),
    )
    .then(
      () => console.info("Lastro bank transaction deletion test passed."),
      (error: unknown) =>
        console.error("Lastro bank transaction deletion test failed.", error),
    );
  void import("../features/bank-transactions/bank-transaction-collection.android-test")
    .then(({ testBankTransactionDatabaseReopen }) =>
      testBankTransactionDatabaseReopen(),
    )
    .then(
      () => console.info("Lastro bank transaction persistence test passed."),
      (error: unknown) =>
        console.error(
          "Lastro bank transaction persistence test failed.",
          error,
        ),
    );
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

  useEffect(() => {
    void getAppPersistence().then(
      () => setDatabaseStatus("ready"),
      (error: unknown) => {
        console.error("Lastro could not open its database.", error);
        setDatabaseStatus("failed");
      },
    );
  }, []);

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
        <Stack.Screen name="bank-transactions/[transactionId]" />
        <Stack.Screen name="bank-transactions/[transactionId]/edit" />
        <Stack.Screen name="credit-card-purchases/[purchaseId]" />
      </Stack>
    </>
  );
}
