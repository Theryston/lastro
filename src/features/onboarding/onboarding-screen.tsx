import { createContext, useContext } from "react";
import { Text } from "react-native";

import { BankAccountRegistrationForm } from "../bank-accounts/add-bank-account-screen";
import { CreditCardRegistrationForm } from "../credit-cards/add-credit-card-screen";
import type { OnboardingStep } from "./onboarding";

export const OnboardingContext = createContext<{
  step: OnboardingStep;
  advance: (step: OnboardingStep) => void;
} | null>(null);

export default function OnboardingScreen() {
  const onboarding = useContext(OnboardingContext);
  if (!onboarding || onboarding.step === "complete") return null;

  if (onboarding.step === "credit-card") {
    return (
      <CreditCardRegistrationForm
        navigation={<OnboardingProgress step={2} />}
        onSaved={() => onboarding.advance("complete")}
      />
    );
  }

  const hasCard = onboarding.step === "bank-account-with-card";
  return (
    <BankAccountRegistrationForm
      navigation={<OnboardingProgress step={hasCard ? 2 : 1} />}
      onSaved={() => onboarding.advance(hasCard ? "complete" : "credit-card")}
    />
  );
}

function OnboardingProgress({ step }: { step: 1 | 2 }) {
  return (
    <Text className="font-strong text-caption text-muted">
      Step {step} of 2
    </Text>
  );
}
