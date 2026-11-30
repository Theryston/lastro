import { useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";
import { formatCreditCardAmount, type CreditCard } from "./credit-card";
import { useCreditCards } from "./use-credit-cards";

function CreditCardRow({ card }: { card: CreditCard }) {
  const router = useRouter();
  const limit = formatCreditCardAmount(card.limitInCents);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open statement for ${card.name}, credit limit ${limit}`}
      className="active:opacity-75"
      onPress={() =>
        router.push({
          pathname: "/statement/[cardId]",
          params: { cardId: card.id },
        })
      }
    >
      <Card>
        <View className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="shrink font-emphasis text-section text-ink">
              {card.name}
            </Text>
            <Image
              accessible={false}
              source={require("../../shared/ui/assets/statement.png")}
              tintColor={colors.positive}
              className="size-5"
            />
          </View>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text className="font-body text-body text-muted">Credit limit</Text>
            <Text className="font-strong text-body text-ink">{limit}</Text>
          </View>
          <View className="items-center rounded-field border border-line p-2">
            <Text className="font-emphasis text-body text-forest">
              Open statement
            </Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

export default function CreditCardList() {
  const router = useRouter();
  const state = useCreditCards();
  const cards = state.status === "ready" ? state.cards : [];

  return (
    <Page title="My cards">
      {cards.length > 0 ? (
        <View className="gap-2">
          {cards.map((card) => (
            <CreditCardRow key={card.id} card={card} />
          ))}
        </View>
      ) : (
        <Card>
          <Text className="font-body text-body text-muted">
            {
              {
                loading: "Loading credit cards…",
                failed: "Could not load credit cards.",
                ready: "No credit cards yet.",
              }[state.status]
            }
          </Text>
        </Card>
      )}
      <Button
        label="Add credit card"
        variant="secondary"
        onPress={() => router.navigate("/add-credit-card")}
      />
    </Page>
  );
}
