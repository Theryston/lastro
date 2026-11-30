import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatLocalDate, formatLocalMonth } from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { formatCreditCardAmount, getCreditCardName } from "./credit-card";
import { getCurrentCreditCardStatement } from "./credit-card-statement";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

const statementMessages = {
  loading: "Loading statement…",
  failed: "Could not load the statement.",
  ready: "This credit card could not be found.",
};

export default function CreditCardStatementScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const state = useCreditCards();
  const purchases = useCreditCardPurchases();
  const today = useLocalToday();
  const card =
    state.status === "ready"
      ? state.cards.find((candidate) => candidate.id === cardId)
      : undefined;
  const statement =
    card &&
    purchases.status === "ready" &&
    getCurrentCreditCardStatement(card, today, purchases.purchases);
  let status = state.status;
  if (card) status = purchases.status;

  return (
    <Page title="My statement" date={today}>
      {state.status === "ready" && card && statement ? (
        <>
          <Card>
            <Text className="text-center font-emphasis text-body text-ink">
              {formatLocalMonth(statement.closingDate)}
            </Text>
          </Card>
          <Card tone="summary">
            <View className="flex-row items-center justify-between gap-2">
              <View className="shrink flex-row items-center gap-2">
                <Image
                  accessible={false}
                  source={require("../../shared/ui/assets/statement.png")}
                  tintColor={colors.lime}
                  className="size-5"
                />
                <Text className="shrink font-emphasis text-body text-light">
                  {getCreditCardName(card, state.cards)}
                </Text>
              </View>
              <Text className="rounded-field bg-lime/20 px-2 py-1 font-emphasis text-caption text-lime">
                Open
              </Text>
            </View>
            <Text className="mt-2 font-emphasis text-title text-surface">
              {formatCreditCardAmount(statement.totalInCents)}
            </Text>
            {statement.purchases.length === 0 && (
              <Text className="mt-2 font-body text-body text-light">
                No purchases in this statement yet.
              </Text>
            )}
          </Card>
          <Card>
            <View className="flex-row">
              <View className="flex-1 gap-1 pr-3">
                <Text className="font-body text-body text-muted">
                  Closing date
                </Text>
                <Text className="font-emphasis text-body text-ink">
                  {formatLocalDate(statement.closingDate)}
                </Text>
              </View>
              <View className="flex-1 gap-1 border-l border-line pl-3">
                <Text className="font-body text-body text-muted">Due date</Text>
                <Text className="font-emphasis text-body text-ink">
                  {formatLocalDate(statement.dueDate)}
                </Text>
              </View>
            </View>
          </Card>
        </>
      ) : (
        <Card>
          <Text
            accessibilityLiveRegion="polite"
            className="font-body text-body text-muted"
          >
            {statementMessages[status]}
          </Text>
        </Card>
      )}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="My cards"
        onPress={() => router.dismissTo("/statement")}
        className="min-h-11 items-center justify-center active:opacity-75"
      >
        <Text className="font-emphasis text-body text-positive">My cards</Text>
      </Pressable>
    </Page>
  );
}
