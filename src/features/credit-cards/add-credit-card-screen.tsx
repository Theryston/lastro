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
import { TextField } from "../../shared/ui/text-field";
import { registerCreditCard } from "./credit-card-collection";
import { CreditCardPage } from "./credit-card-page";
import {
  CreditCardRegistrationError,
  type CreditCardRegistration,
  type CreditCardRegistrationErrors,
} from "./credit-card-registration";

const fields = [
  {
    key: "name",
    label: "Name",
    placeholder: "Enter a card name",
    inputMode: "text",
  },
  {
    key: "limit",
    label: "Credit limit (R$)",
    placeholder: "0,00",
    inputMode: "decimal",
  },
  {
    key: "closingDay",
    label: "Closing day",
    placeholder: "e.g. 25",
    inputMode: "numeric",
  },
  {
    key: "dueDay",
    label: "Due day",
    placeholder: "e.g. 2",
    inputMode: "numeric",
  },
] as const;

const purchaseBackLink = {
  href: "/add-transaction",
  label: "Purchase",
  accessibilityLabel: "Back to purchase",
} as const;

export default function AddCreditCardScreen() {
  const router = useRouter();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const backLink =
    returnTo === "fixed-cost"
      ? {
          ...purchaseBackLink,
          label: "Fixed cost",
          accessibilityLabel: "Back to fixed cost",
        }
      : returnTo === "purchase"
        ? purchaseBackLink
        : undefined;

  return (
    <CreditCardRegistrationForm
      backLink={backLink}
      onSaved={(registeredCardId) =>
        router.dismissTo(
          backLink
            ? { pathname: backLink.href, params: { registeredCardId } }
            : "/statement",
        )
      }
    />
  );
}

export function CreditCardRegistrationForm({
  backLink,
  navigation,
  onboarding = false,
  onSaved,
}: {
  backLink?: ComponentProps<typeof CreditCardPage>["backLink"];
  navigation?: ReactNode;
  onboarding?: boolean;
  onSaved: (registeredCardId: string) => void | Promise<void>;
}) {
  const [values, setValues] = useState<CreditCardRegistration>({
    name: "",
    limit: "",
    closingDay: "",
    dueDay: "",
  });
  const [fieldErrors, setFieldErrors] = useState<CreditCardRegistrationErrors>(
    {},
  );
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

  async function saveCard() {
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setFieldErrors({});
    setSaveError(false);

    try {
      const registeredCardId = await registerCreditCard(values);
      if (onboarding || focused.current) await onSaved(registeredCardId);
    } catch (error) {
      if (error instanceof CreditCardRegistrationError) {
        setFieldErrors(error.fields);
      } else {
        console.error("Lastro could not save the credit card.", error);
        setSaveError(true);
      }
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <CreditCardPage
      title="Add credit card"
      backDisabled={isSaving}
      backLink={backLink}
      navigation={navigation}
    >
      <View className="gap-4">
        {fields.map(({ key, label, placeholder, inputMode }) => (
          <View key={key} className="gap-1.5">
            <TextField
              label={label}
              placeholder={placeholder}
              inputMode={inputMode}
              value={values[key]}
              onChangeText={(value) => {
                setValues((current) => ({ ...current, [key]: value }));
                setFieldErrors((current) => ({ ...current, [key]: undefined }));
              }}
              editable={!isSaving}
            />
            {fieldErrors[key] && (
              <Text
                accessibilityRole="alert"
                className="font-body text-body text-negative"
              >
                {fieldErrors[key]}
              </Text>
            )}
          </View>
        ))}
        {saveError && (
          <Text
            accessibilityRole="alert"
            className="font-body text-body text-negative"
          >
            Could not save the credit card. Try again.
          </Text>
        )}
        <Button
          label={isSaving ? "Saving credit card…" : "Add credit card"}
          disabled={isSaving}
          onPress={() => void saveCard()}
        />
      </View>
    </CreditCardPage>
  );
}
