import { Text } from "react-native";

import { getFixedCostTermFields } from "../fixed-costs/fixed-cost-panels";
import type { BankRecurrenceInput } from "./bank-recurrence";

export { FixedCostSummary as BankRecurrenceSummary } from "../fixed-costs/fixed-cost-panels";

export function getBankRecurrenceTermFields(
  recurrence: BankRecurrenceInput,
  accountName: string,
) {
  return getFixedCostTermFields(recurrence, {
    label: "Source account",
    value: accountName,
  });
}

export function BankRecurrenceMessage({ children }: { children: string }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      className="font-body text-body text-muted"
    >
      {children}
    </Text>
  );
}
