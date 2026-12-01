import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { getBankAccountCollection } from "../bank-accounts/bank-account-collection";
import { getCreditCardCollection } from "../credit-cards/credit-card-collection";

type OnboardingStorage = {
  accounts: Awaited<ReturnType<typeof getBankAccountCollection>>;
  cards: Awaited<ReturnType<typeof getCreditCardCollection>>;
};

export type OnboardingStep =
  "bank-account" | "bank-account-with-card" | "credit-card" | "complete";

export async function readOnboardingStep({
  accounts,
  cards,
}: OnboardingStorage): Promise<OnboardingStep> {
  await Promise.all([
    preloadRecoverableCollection(accounts),
    preloadRecoverableCollection(cards),
  ]);
  if (accounts.size === 0) {
    return cards.size === 0 ? "bank-account" : "bank-account-with-card";
  }
  return cards.size === 0 ? "credit-card" : "complete";
}

let appOnboardingStep: Promise<OnboardingStep> | undefined;

export function getAppOnboardingStep() {
  appOnboardingStep ??= Promise.all([
    getBankAccountCollection(),
    getCreditCardCollection(),
  ])
    .then(([accounts, cards]) => readOnboardingStep({ accounts, cards }))
    .catch((error: unknown) => {
      appOnboardingStep = undefined;
      throw error;
    });

  return appOnboardingStep;
}

export function setAppOnboardingStep(step: OnboardingStep) {
  appOnboardingStep = Promise.resolve(step);
}
