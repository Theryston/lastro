import { useLocalSearchParams, useRouter } from "expo-router";

import { getExpenseCategoryLabel } from "../../shared/finance/expense-category";
import { Button } from "../../shared/ui/button";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import {
  bankRecurrenceStatusLabels,
  getBankRecurrenceCharge,
  getBankRecurrenceFrequencyLabel,
} from "./bank-recurrence";
import {
  BankRecurrenceMessage,
  BankRecurrenceSummary,
} from "./bank-recurrence-panels";
import { getBankRecurrenceHref } from "./bank-recurrence-routes";
import { useBankRecurrenceDetail } from "./use-bank-recurrence-detail";

export default function BankRecurrenceChargeDetailScreen() {
  const router = useRouter();
  const { recurrenceId, scheduledDate } = useLocalSearchParams<{
    recurrenceId: string;
    scheduledDate: string;
  }>();
  const state = useBankRecurrenceDetail(recurrenceId);

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(getBankRecurrenceHref(recurrenceId));
  }

  if (state.status !== "ready") {
    return (
      <TransactionPage title="Charge details" onBack={goBack}>
        <BankRecurrenceMessage>{state.message}</BankRecurrenceMessage>
      </TransactionPage>
    );
  }

  const charge = getBankRecurrenceCharge(
    state.recurrence,
    scheduledDate,
    state.today,
  );
  if (!charge) {
    return (
      <TransactionPage title="Charge details" onBack={goBack}>
        <BankRecurrenceMessage>
          This charge could not be found.
        </BankRecurrenceMessage>
      </TransactionPage>
    );
  }

  return (
    <TransactionPage title="Charge details" onBack={goBack}>
      <BankRecurrenceSummary amountInCents={charge.amountInCents} />
      <TransactionFields
        rows={[
          { label: "Description", value: charge.description },
          { label: "Source account", value: state.accountName },
          {
            label: "Category",
            value: getExpenseCategoryLabel(charge.category),
          },
          {
            label: "Frequency",
            value: getBankRecurrenceFrequencyLabel(charge.frequency),
          },
          {
            label: "Scheduled date",
            value: formatDateOnly(charge.scheduledDate),
          },
          { label: "Status", value: bankRecurrenceStatusLabels[charge.status] },
        ]}
      />
      <Button
        label="View recurrence"
        variant="secondary"
        onPress={() => router.navigate(getBankRecurrenceHref(recurrenceId))}
      />
    </TransactionPage>
  );
}
