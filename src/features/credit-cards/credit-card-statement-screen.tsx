import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";
import { formatCreditCardAmount } from "./credit-card";
import { getCurrentCreditCardStatement } from "./credit-card-statement";
import { useCreditCards } from "./use-credit-cards";
import { useStatementDate } from "./use-statement-date";

const cycleFormat = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});

const statementDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const statementMessages = {
  loading: "Loading statement…",
  failed: "Could not load the statement.",
  ready: "This credit card could not be found.",
};

export default function CreditCardStatementScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const state = useCreditCards();
  const today = useStatementDate();
  const card =
    state.status === "ready"
      ? state.cards.find((candidate) => candidate.id === cardId)
      : undefined;
  const statement = card && getCurrentCreditCardStatement(card, today);

  return (
    <Page title="My statement" date={today}>
      {card && statement ? (
        <>
          <Card>
            <Text className="text-center font-emphasis text-body text-ink">
              {cycleFormat.format(statement.closingDate)}
            </Text>
          </Card>
          <Card tone="summary">
            <View className="flex-row items-center gap-2">
              <Image
                accessible={false}
                source={require("../../shared/ui/assets/statement.png")}
                tintColor={colors.lime}
                className="size-5"
              />
              <Text className="shrink font-emphasis text-body text-light">
                {card.name}
              </Text>
            </View>
            <Text className="mt-2 font-emphasis text-title text-surface">
              {formatCreditCardAmount(statement.totalInCents)}
            </Text>
            <Text className="mt-2 font-body text-body text-light">
              No transactions yet.
            </Text>
          </Card>
          <Card>
            <View className="flex-row">
              <View className="flex-1 gap-1 pr-3">
                <Text className="font-body text-body text-muted">
                  Closing date
                </Text>
                <Text className="font-emphasis text-body text-ink">
                  {statementDateFormat.format(statement.closingDate)}
                </Text>
              </View>
              <View className="flex-1 gap-1 border-l border-line pl-3">
                <Text className="font-body text-body text-muted">Due date</Text>
                <Text className="font-emphasis text-body text-ink">
                  {statementDateFormat.format(statement.dueDate)}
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
            {statementMessages[state.status]}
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
