import { useState } from "react";
import { Text, View } from "react-native";

import { formatDateOnly } from "../../shared/ui/local-date";
import { formatAccountBalance } from "./bank-account";
import type { DailyBalance } from "./bank-overview";

const chartHeight = 56;
const chartInset = 5;
const lineWidth = 2;

function BalancePoint({ top, left }: { top: number; left: boolean }) {
  return (
    <View
      className="absolute size-2 rounded-full bg-lime"
      style={{ top: top - 4, ...(left ? { left: -4 } : { right: -4 }) }}
    />
  );
}

export function DailyBalanceChart({
  dailyBalances,
}: {
  dailyBalances: readonly DailyBalance[];
}) {
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const lastIndex = dailyBalances.length - 1;
  const dayIndex = Math.min(selectedIndex ?? lastIndex, lastIndex);
  const selectedDay = dailyBalances[dayIndex];
  const firstDate = dailyBalances[0].date;
  const balances = dailyBalances.map(({ balanceInCents }) => balanceInCents);
  let minBalance = balances[0];
  let maxBalance = minBalance;
  for (const balance of balances) {
    if (balance < minBalance) minBalance = balance;
    if (balance > maxBalance) maxBalance = balance;
  }
  const range = maxBalance - minBalance;
  const position = balances.map((balance) =>
    range === 0n
      ? chartHeight / 2
      : chartHeight -
        chartInset -
        (Number(balance - minBalance) / Number(range)) *
          (chartHeight - 2 * chartInset),
  );

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Daily account balance"
      accessibilityHint="Adjust to hear the balance for a different date"
      accessibilityLiveRegion="polite"
      accessibilityValue={{
        text: `${formatDateOnly(selectedDay.date)}, ${formatAccountBalance(selectedDay.balanceInCents)}`,
      }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        const nextIndex = dayIndex + (actionName === "increment" ? 1 : -1);
        if (nextIndex >= 0 && nextIndex <= lastIndex)
          setSelectedIndex(nextIndex);
      }}
      className="mt-3 gap-2"
    >
      <View
        importantForAccessibility="no-hide-descendants"
        className="mx-1 flex-row"
        style={{ height: chartHeight }}
      >
        {position.slice(0, -1).map((top, index) => {
          const nextTop = position[index + 1];
          return (
            <View key={dailyBalances[index].date} className="flex-1">
              <View
                className="absolute inset-x-0 bottom-0 bg-lime/10"
                style={{ top }}
              />
              <View
                className="absolute inset-x-0 bg-lime"
                style={{ top: top - lineWidth / 2, height: lineWidth }}
              />
              <View
                className="absolute bg-lime"
                style={{
                  top: Math.min(top, nextTop) - lineWidth / 2,
                  right: -lineWidth / 2,
                  height: Math.abs(nextTop - top) + lineWidth,
                  width: lineWidth,
                }}
              />
            </View>
          );
        })}
        {lastIndex > 0 && <BalancePoint top={position[0]} left />}
        <BalancePoint top={position[lastIndex]} left={lastIndex === 0} />
      </View>
      <View
        importantForAccessibility="no-hide-descendants"
        className="flex-row justify-between"
      >
        {lastIndex > 0 && (
          <Text className="font-body text-caption text-light">
            {formatDateOnly(firstDate)}
          </Text>
        )}
        <Text className="font-body text-caption text-light">Today</Text>
      </View>
    </View>
  );
}
