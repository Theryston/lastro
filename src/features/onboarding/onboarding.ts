import { preloadRecoverableCollection } from "../../shared/persistence/preload-recoverable-collection";
import { getBankAccountCollection } from "../bank-accounts/bank-account-collection";
import { getCreditCardCollection } from "../credit-cards/credit-card-collection";

type OnboardingStorage = {
  accounts: Awaited<ReturnType<typeof getBankAccountCollection>>;
  cards: Awaited<ReturnType<typeof getCreditCardCollection>>;
};

export type OnboardingStep =
  "bank-account" | "bank-account-with-card" | "credit-card" | "complete";

type OnboardingProgress = {
  bankAccount: boolean;
  creditCard: boolean;
};

export type OnboardingRegistration = keyof OnboardingProgress;

async function readOnboardingProgress({ accounts, cards }: OnboardingStorage) {
  await Promise.all([
    preloadRecoverableCollection(accounts),
    preloadRecoverableCollection(cards),
  ]);
  return { bankAccount: accounts.size > 0, creditCard: cards.size > 0 };
}

function getOnboardingStep({
  bankAccount,
  creditCard,
}: OnboardingProgress): OnboardingStep {
  if (!bankAccount) {
    return creditCard ? "bank-account-with-card" : "bank-account";
  }
  return creditCard ? "complete" : "credit-card";
}

export async function readOnboardingStep(storage: OnboardingStorage) {
  return getOnboardingStep(await readOnboardingProgress(storage));
}

let appOnboardingProgress: Promise<OnboardingProgress> | undefined;

function getAppOnboardingProgress() {
  appOnboardingProgress ??= Promise.all([
    getBankAccountCollection(),
    getCreditCardCollection(),
  ])
    .then(([accounts, cards]) => readOnboardingProgress({ accounts, cards }))
    .catch((error: unknown) => {
      appOnboardingProgress = undefined;
      throw error;
    });

  return appOnboardingProgress;
}

export async function getAppOnboardingStep() {
  return getOnboardingStep(await getAppOnboardingProgress());
}

export async function recordOnboardingRegistration(
  registration: OnboardingRegistration,
) {
  const progress = await getAppOnboardingProgress();
  progress[registration] = true;
  return getOnboardingStep(progress);
}
