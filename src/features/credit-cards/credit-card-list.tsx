import { useRouter } from "expo-router";
import { Image, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";
import { formatCreditCardAmount, type CreditCard } from "./credit-card";
import { useCreditCards } from "./use-credit-cards";

function CreditCardRow({ card }: { card: CreditCard }) {
  return (
    <Card>
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Image
            accessible={false}
            source={require("../../shared/ui/assets/statement.png")}
            tintColor={colors.positive}
            className="size-5"
          />
          <Text className="shrink font-emphasis text-section text-ink">
            {card.name}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text className="font-body text-body text-muted">Credit limit</Text>
          <Text className="font-strong text-body text-ink">
            {formatCreditCardAmount(card.limitInCents)}
          </Text>
        </View>
      </View>
    </Card>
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
