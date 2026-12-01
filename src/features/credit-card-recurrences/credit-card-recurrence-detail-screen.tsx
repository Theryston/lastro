import { useLocalSearchParams, useRouter } from "expo-router";
import { Text, View } from "react-native";

import { formatBrlAmount } from "../../shared/finance/format-brl-amount";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { formatDateOnly } from "../../shared/ui/local-date";
import {
  TransactionFields,
  TransactionPage,
} from "../../shared/ui/transaction-panels";
import { TransactionRow } from "../../shared/ui/transaction-row";
import { resolveCategory } from "../categories/category";
import { CategoryIcon } from "../categories/category-icon";
import { useCategories } from "../categories/category-storage";
import {
  FixedCostSummary,
  getFixedCostTermFields,
} from "../fixed-costs/fixed-cost-panels";
import {
  creditCardRecurrenceStatusLabels,
  getCreditCardRecurrenceDetail,
} from "./credit-card-recurrence";
import { CreditCardRecurrenceManagement } from "./credit-card-recurrence-management-panel";
import { getCreditCardRecurrenceChargeHref } from "./credit-card-recurrence-routes";
import { CreditCardRecurrenceStatementLink } from "./credit-card-recurrence-statement-link";
import { useCreditCardRecurrenceDetail } from "./use-credit-card-recurrence-detail";

export default function CreditCardRecurrenceDetailScreen() {
  const router = useRouter();
  const { recurrenceId, scheduledDate } = useLocalSearchParams<{
    recurrenceId: string;
    scheduledDate?: string;
  }>();
  const state = useCreditCardRecurrenceDetail(recurrenceId);
  const categories = useCategories();

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/fixed-costs");
  }

  if (state.status !== "ready") {
    return (
      <TransactionPage title="Recurrence details" onBack={goBack}>
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-body text-muted"
        >
          {state.message}
        </Text>
      </TransactionPage>
    );
  }

  const { recurrence, today, card, cardName, records } = state;
  const { nextCharge, history, statementCharge } =
    getCreditCardRecurrenceDetail(recurrence, today, records, scheduledDate);
  const { endedOn } = recurrence;

  return (
    <TransactionPage title="Recurrence details" onBack={goBack}>
      <FixedCostSummary amountInCents={recurrence.amountInCents} />
      <TransactionFields
        rows={[
          ...getFixedCostTermFields(recurrence, {
            label: "Credit card",
            value: cardName,
          }),
          { label: "Type", value: "Recurring card charge" },
          { label: "Status", value: endedOn ? "Ended" : "Active" },
          {
            label: "Next charge",
            value: nextCharge
              ? formatDateOnly(nextCharge.scheduledDate)
              : "No upcoming charge",
          },
          ...(endedOn
            ? [{ label: "End date", value: formatDateOnly(endedOn) }]
            : []),
        ]}
      />
      {statementCharge && (
        <CreditCardRecurrenceStatementLink
          card={card}
          today={today}
          records={records}
          scheduledDate={statementCharge.scheduledDate}
        />
      )}
      {nextCharge && (
        <Button
          label="View next charge"
          variant="secondary"
          onPress={() =>
            router.push(getCreditCardRecurrenceChargeHref(nextCharge))
          }
        />
      )}
      {!endedOn && (
        <CreditCardRecurrenceManagement
          key={recurrence.id}
          recurrence={recurrence}
        />
      )}
      {history.length > 0 && (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="font-emphasis text-section text-ink"
          >
            Charge history
          </Text>
          <Card>
            {history.map((charge) => {
              const category =
                categories.status === "ready"
                  ? resolveCategory(categories.items, charge.category)
                  : undefined;
              const status = creditCardRecurrenceStatusLabels[charge.status];
              return (
                <TransactionRow
                  key={charge.scheduledDate}
                  title={formatDateOnly(charge.scheduledDate)}
                  detail={category ? `${status} · ${category.name}` : status}
                  amount={formatBrlAmount(charge.amountInCents)}
                  icon={
                    category ? (
                      <CategoryIcon icon={category.icon} />
                    ) : (
                      <Text className="font-emphasis text-body text-positive">
                        ↻
                      </Text>
                    )
                  }
                  onPress={() =>
                    router.push(getCreditCardRecurrenceChargeHref(charge))
                  }
                />
              );
            })}
          </Card>
        </View>
      )}
    </TransactionPage>
  );
}
