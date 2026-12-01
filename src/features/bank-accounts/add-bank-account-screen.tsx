import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  useCallback,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { BackHandler, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { SelectField } from "../../shared/ui/select-field";
import { TextField } from "../../shared/ui/text-field";
import { bankAccountTypeLabels, bankAccountTypes } from "./bank-account";
import {
  BankAccountNameRequiredError,
  registerBankAccount,
} from "./bank-account-collection";
import { BankAccountPage } from "./bank-account-page";

const accountTypeOptions = bankAccountTypes.map((type) => ({
  value: type,
  label: bankAccountTypeLabels[type],
}));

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
        <SelectField
          label="Account type"
          placeholder="Select an account type"
          options={accountTypeOptions}
          value={type}
          open={typesOpen}
          disabled={isSaving}
          onToggle={() => setTypesOpen((open) => !open)}
          onSelect={(option) => {
            setType(option);
            setTypesOpen(false);
          }}
        />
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
