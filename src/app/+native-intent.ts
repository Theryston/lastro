import { getAppOnboardingStep } from "../features/onboarding/onboarding";

export async function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  const step = await getAppOnboardingStep().catch(() => undefined);
  if (step === "complete") return path;

  // Warm links leave the pending form in place with its current values.
  return initial ? "/onboarding" : "";
}
