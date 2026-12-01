import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { getExpenseCategoryLabel } from "../../shared/finance/expense-category";
import { getRecurrenceFrequencyLabel } from "../../shared/finance/recurrence-calendar";
import { Button } from "../../shared/ui/button";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import { FixedCostSummary } from "../fixed-costs/fixed-cost-panels";
import {
  creditCardRecurrenceStatusLabels,
  getCreditCardRecurrenceCharge,
  getCreditCardRecurrenceChargeAction,
} from "./credit-card-recurrence";
import { CreditCardRecurrenceChargeActionButton } from "./credit-card-recurrence-charge-action";
import { getCreditCardRecurrenceHref } from "./credit-card-recurrence-routes";
import { useCreditCardRecurrenceDetail } from "./use-credit-card-recurrence-detail";

export default function CreditCardRecurrenceChargeDetailScreen() {
  const router = useRouter();
  const { recurrenceId, scheduledDate } = useLocalSearchParams<{
    recurrenceId: string;
    scheduledDate: string;
  }>();
  const state = useCreditCardRecurrenceDetail(recurrenceId);
  const recurrenceHref = getCreditCardRecurrenceHref(
    recurrenceId,
    scheduledDate,
  );

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(recurrenceHref);
  }

  const charge =
    state.status === "ready"
      ? getCreditCardRecurrenceCharge(
          state.recurrence,
          scheduledDate,
          state.records,
        )
      : undefined;
  if (state.status !== "ready" || !charge) {
    return (
      <TransactionPage title="Charge details" onBack={goBack}>
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {state.status === "ready"
            ? "This charge could not be found."
            : state.message}
        </Text>
      </TransactionPage>
    );
  }

  const action = getCreditCardRecurrenceChargeAction(
    state.recurrence,
    charge,
    state.today,
  );
  return (
    <TransactionPage title="Charge details" onBack={goBack}>
      <FixedCostSummary amountInCents={charge.amountInCents} />
      <TransactionFields
        rows={[
          { label: "Description", value: charge.description },
          { label: "Credit card", value: state.cardName },
          {
            label: "Category",
            value: getExpenseCategoryLabel(charge.category),
          },
          {
            label: "Frequency",
            value: getRecurrenceFrequencyLabel(charge.frequency),
          },
          {
            label: "Scheduled date",
            value: formatDateOnly(charge.scheduledDate),
          },
          {
            label: "Status",
            value: creditCardRecurrenceStatusLabels[charge.status],
          },
        ]}
      />
      {action && (
        <CreditCardRecurrenceChargeActionButton
          key={`${recurrenceId}:${scheduledDate}:${action}`}
          action={action}
          charge={charge}
        />
      )}
      <Button
        label="View recurrence"
        variant="secondary"
        onPress={() => router.navigate(recurrenceHref)}
      />
    </TransactionPage>
  );
}
