import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  useCallback,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { BackHandler, Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import colors from "../../shared/ui/colors.json";
import { TextField } from "../../shared/ui/text-field";
import { bankAccountTypeLabels, bankAccountTypes } from "./bank-account";
import {
  BankAccountNameRequiredError,
  registerBankAccount,
} from "./bank-account-collection";
import { BankAccountPage } from "./bank-account-page";

export default function AddBankAccountScreen() {
  const router = useRouter();
  const { returnTo, cardId, month } = useLocalSearchParams<{
    returnTo?: string;
    cardId?: string;
    month?: string;
  }>();
  const backLink =
    returnTo === "transaction"
      ? ({ href: "/add-transaction", label: "Transaction" } as const)
      : returnTo === "statement-payment" && cardId && month
        ? ({
            href: {
              pathname: "/statement-payments/[cardId]/[month]",
              params: { cardId, month },
            },
            label: "payment",
          } as const)
        : undefined;

  return (
    <BankAccountRegistrationForm
      backLink={backLink}
      onSaved={() => router.dismissTo(backLink?.href ?? "/")}
    />
  );
}

export function BankAccountRegistrationForm({
  backLink,
  navigation,
  onboarding = false,
  onSaved,
}: {
  backLink?: ComponentProps<typeof BankAccountPage>["backLink"];
  navigation?: ReactNode;
  onboarding?: boolean;
  onSaved: () => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState(bankAccountTypes[0]);
  const [typesOpen, setTypesOpen] = useState(false);
  const [nameError, setNameError] = useState("");
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const focused = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (onboarding) return;
      focused.current = true;
      const backSubscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => saving.current,
      );
      return () => {
        backSubscription.remove();
        focused.current = false;
      };
    }, [onboarding]),
  );

  async function saveAccount() {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setNameError("");
    setSaveError(false);

    try {
      await registerBankAccount({ name, type });
      if (onboarding || focused.current) await onSaved();
    } catch (error) {
      if (error instanceof BankAccountNameRequiredError) {
        setNameError(error.message);
      } else {
        console.error("Lastro could not save the bank account.", error);
        setSaveError(true);
      }
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <BankAccountPage
      title="Add account"
      backDisabled={isSaving}
      backLink={backLink}
      navigation={navigation}
    >
      <View className="gap-4">
        <View className="gap-1.5">
          <TextField
            label="Account name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setNameError("");
            }}
            editable={!isSaving}
            placeholder="Enter an account name"
            autoCapitalize="sentences"
            returnKeyType="done"
          />
          {nameError && (
            <Text
              accessibilityRole="alert"
              className="font-body text-body text-negative"
            >
              {nameError}
            </Text>
          )}
        </View>
        <View className="gap-1.5">
          <Text className="font-strong text-caption text-ink">
            Account type
          </Text>
          <Pressable
            accessibilityRole="combobox"
            accessibilityLabel="Account type"
            accessibilityValue={{ text: bankAccountTypeLabels[type] }}
            accessibilityState={{ expanded: typesOpen, disabled: isSaving }}
            disabled={isSaving}
            onPress={() => setTypesOpen(!typesOpen)}
            className="min-h-11 flex-row items-center justify-between rounded-field border border-line bg-surface px-3 py-2"
          >
            <Text className="font-body text-body text-ink">
              {bankAccountTypeLabels[type]}
            </Text>
            <Image
              accessible={false}
              source={require("../../shared/ui/assets/chevron-right.png")}
              tintColor={colors.muted}
              className={typesOpen ? "-rotate-90" : "rotate-90"}
            />
          </Pressable>
          {typesOpen && (
            <View className="rounded-field border border-line bg-surface p-1">
              {bankAccountTypes.map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: type === option }}
                  disabled={isSaving}
                  onPress={() => {
                    setType(option);
                    setTypesOpen(false);
                  }}
                  className={`min-h-11 justify-center rounded-field px-2 py-2 active:opacity-75 ${type === option ? "bg-mint" : ""}`}
                >
                  <Text className="font-body text-body text-ink">
                    {bankAccountTypeLabels[option]}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        {saveError && (
          <Text
            accessibilityRole="alert"
            className="font-body text-body text-negative"
          >
            Could not save the account. Try again.
          </Text>
        )}
        <Button
          label={isSaving ? "Saving account…" : "Add account"}
          disabled={isSaving}
          onPress={() => void saveAccount()}
        />
      </View>
    </BankAccountPage>
  );
}
