import { Text, View } from "react-native";

import { formatAccountBalance } from "./bank-account";

export function MonthlyCashFlow({
  inflowsInCents,
  outflowsInCents,
  placement,
}: {
  inflowsInCents: bigint;
  outflowsInCents: bigint;
  placement: "summary-footer" | "statement";
}) {
  const isSummaryFooter = placement === "summary-footer";

  return (
    <View
      className={
        isSummaryFooter
          ? "flex-row bg-deep px-screen py-control"
          : "flex-row rounded-card bg-deep p-control"
      }
    >
      <View className="flex-1 gap-1 pr-3">
        <Text className="font-body text-caption text-light">
          {isSummaryFooter ? "This month’s inflows" : "Inflows"}
        </Text>
        <Text className="font-emphasis text-body text-lime">
          {formatAccountBalance(inflowsInCents)}
        </Text>
      </View>
      <View className="flex-1 gap-1 border-l border-light/25 pl-3">
        <Text className="font-body text-caption text-light">
          {isSummaryFooter ? "This month’s outflows" : "Outflows"}
        </Text>
        <Text className="font-emphasis text-body text-surface">
          {formatAccountBalance(outflowsInCents)}
        </Text>
      </View>
    </View>
  );
}
