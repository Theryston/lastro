import { createContext, useContext } from "react";
import { Text } from "react-native";

import { CreditCardRegistrationForm } from "../credit-cards/add-credit-card-screen";
import type { OnboardingStep } from "./onboarding";

export const OnboardingContext = createContext<{
  step: OnboardingStep;
  advance: (step: OnboardingStep) => void;
} | null>(null);

export default function OnboardingScreen() {
  const onboarding = useContext(OnboardingContext);
  if (onboarding?.step !== "credit-card") return null;

  return (
    <CreditCardRegistrationForm
      navigation={<OnboardingProgress step={2} />}
      onSaved={() => onboarding.advance("complete")}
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
