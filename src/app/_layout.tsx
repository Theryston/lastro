import "../global.css";

import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { useFonts } from "expo-font";
import {
  Stack,
  usePathname,
  useRootNavigationState,
  useRouter,
} from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, StatusBar, Text, View } from "react-native";

import { recoverPendingCategoryDeletion } from "../features/categories/category-deletion";
import { useCategoryDeletionPending } from "../features/categories/category-storage";
import { getCreditCardRecurrenceStorage } from "../features/credit-card-recurrences/credit-card-recurrence-collection";
import { processDueCreditCardRecurrences } from "../features/credit-card-recurrences/credit-card-recurrence-posting";
import { useCreditCardRecurrences } from "../features/credit-card-recurrences/use-credit-card-recurrences";
import {
  RecurrenceReviewContext,
  type RecurrenceReviewDraft,
} from "../features/fixed-costs/recurrence-edit-review-context";
import { recoverPendingRecurrenceEdits } from "../features/fixed-costs/recurrence-edit-storage";
import { OnboardingContext } from "../features/onboarding/onboarding-screen";
import {
  getAppOnboardingStep,
  recordOnboardingRegistration,
  type OnboardingStep,
} from "../features/onboarding/onboarding";
import {
  consumeDatabaseRestoreOutcome,
  getAppPersistence,
} from "../shared/persistence/local-database";
import { Button } from "../shared/ui/button";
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
  const [startupStatus, setStartupStatus] = useState<
    "loading" | "failed" | OnboardingStep
  >("loading");
  const [storageAttempt, setStorageAttempt] = useState(0);
  const [recurrenceReview, setRecurrenceReview] =
    useState<RecurrenceReviewDraft>();

  useEffect(() => {
    let cancelled = false;
    void recoverPendingCategoryDeletion()
      .then(recoverPendingRecurrenceEdits)
      .then(getAppOnboardingStep)
      .then(
        (step) => {
          if (!cancelled) setStartupStatus(step);
        },
        (error: unknown) => {
          if (cancelled) return;
          console.error("Lastro could not open its database.", error);
          setStartupStatus("failed");
        },
      );
    return () => {
      cancelled = true;
    };
  }, [storageAttempt]);

  if (startupStatus === "failed") {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-paper p-section">
        <Text
          accessibilityRole="alert"
          className="font-body text-body text-ink"
        >
          Could not open local storage.
        </Text>
        <Button
          label="Try again"
          onPress={() => {
            setStartupStatus("loading");
            setStorageAttempt((attempt) => attempt + 1);
          }}
        />
      </View>
    );
  }

  if (startupStatus === "loading" || (!fontsLoaded && !fontError)) {
    return <View className="flex-1 bg-paper" />;
  }

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <ScheduledCardPosting />
      <OnboardingContext
        value={{
          step: startupStatus,
          advance: async (registration) => {
            setStartupStatus(await recordOnboardingRegistration(registration));
          },
        }}
      >
        <RecurrenceReviewContext
          value={{ draft: recurrenceReview, setDraft: setRecurrenceReview }}
        >
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.paper },
            }}
          >
            <Stack.Protected guard={startupStatus !== "complete"}>
              <Stack.Screen name="onboarding" />
            </Stack.Protected>
            <Stack.Protected guard={startupStatus === "complete"}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="backup" />
              <Stack.Screen name="add-account" />
              <Stack.Screen name="add-credit-card" />
              <Stack.Screen name="add-transaction" />
              <Stack.Screen name="bank-accounts/[accountId]" />
              <Stack.Screen name="bank-statement" />
              <Stack.Screen name="bank-recurrences/[recurrenceId]" />
              <Stack.Screen name="bank-recurrences/[recurrenceId]/edit" />
              <Stack.Screen name="bank-recurrences/[recurrenceId]/charges/[scheduledDate]" />
              <Stack.Screen name="bank-transactions/[transactionId]" />
              <Stack.Screen name="bank-transactions/[transactionId]/edit" />
              <Stack.Screen name="credit-card-purchases/[purchaseId]" />
              <Stack.Screen name="credit-card-purchases/[purchaseId]/edit" />
              <Stack.Screen name="statement/[cardId]" />
              <Stack.Screen name="statement-payment-details/[paymentId]" />
              <Stack.Screen name="statement-payments/[cardId]/[month]" />
              <Stack.Screen name="credit-card-recurrences/[recurrenceId]" />
              <Stack.Screen name="credit-card-recurrences/[recurrenceId]/edit" />
              <Stack.Screen
                name="recurrence-edit-review"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.7],
                  sheetCornerRadius: 22,
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen name="credit-card-recurrences/[recurrenceId]/charges/[scheduledDate]" />
            </Stack.Protected>
          </Stack>
        </RecurrenceReviewContext>
        <DatabaseRestoreNotice />
      </OnboardingContext>
    </>
  );
}

function DatabaseRestoreNotice() {
  const router = useRouter();
  const pathname = usePathname();
  const navigationKey = useRootNavigationState()?.key;
  const outcome =
    useRef<ReturnType<typeof consumeDatabaseRestoreOutcome>>(undefined);

  useEffect(() => {
    if (!navigationKey) return;
    outcome.current ??= consumeDatabaseRestoreOutcome();
    if (outcome.current === "restored" && pathname !== "/") {
      router.replace("/");
      return;
    }
    if (outcome.current === "restored") {
      Alert.alert("Backup restored", "Your restored data is ready.");
    } else if (outcome.current === "failed") {
      Alert.alert(
        "Could not restore the backup",
        "Your current data is still on this device.",
      );
    }
    outcome.current = undefined;
  }, [navigationKey, pathname, router]);

  return null;
}

function ScheduledCardPosting() {
  const today = useLocalToday();
  const schedules = useCreditCardRecurrences();
  // A new schedule may have a first charge pending on the current day.
  const scheduleCount =
    schedules.status === "ready" ? schedules.recurrences.length : undefined;
  const deletionPending = useCategoryDeletionPending();

  useEffect(() => {
    if (deletionPending || scheduleCount === 0) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function postScheduledCharges(attempt = 0) {
      if (cancelled || AppState.currentState === "background") return;
      try {
        const storage = await getCreditCardRecurrenceStorage();
        if (!cancelled) await processDueCreditCardRecurrences(storage);
      } catch (error: unknown) {
        if (cancelled) return;
        if (attempt < 3) {
          timer = setTimeout(
            () => void postScheduledCharges(attempt + 1),
            1_000 * 2 ** attempt,
          );
        } else {
          console.error("Lastro could not post scheduled card charges.", error);
        }
      }
    }

    void postScheduledCharges();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deletionPending, scheduleCount, today]);

  return null;
}
