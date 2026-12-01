import { useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { Button } from "../../shared/ui/button";
import { getLocalDateKey } from "../../shared/finance/local-date";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import {
  formatCreditCardAmount,
  getAvailableCreditByCard,
  getCreditCardNames,
  getUnusedCreditInCents,
  type CreditCard,
} from "./credit-card";
import { getCreditCardStatementPayments } from "./credit-card-statement-payment";
import { useCreditCardPurchases } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

function CreditCardAmountRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-2">
      <Text className="font-body text-body text-muted">{label}</Text>
      <Text className="font-strong text-body text-ink">{value}</Text>
    </View>
  );
}

function CreditCardRow({
  card,
  name,
  availableCredit,
  unusedCredit,
}: {
  card: CreditCard;
  name: string;
  availableCredit: string;
  unusedCredit?: string;
}) {
  const router = useRouter();

  return (
    <Card>
      <View className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="shrink font-emphasis text-section text-ink">
            {name}
          </Text>
          <Image
            accessible={false}
            source={require("../../shared/ui/assets/statement.png")}
            tintColor={colors.positive}
            className="size-5"
          />
        </View>
        <CreditCardAmountRow
          label="Total limit"
          value={formatCreditCardAmount(card.limitInCents)}
        />
        <CreditCardAmountRow label="Available credit" value={availableCredit} />
        {unusedCredit && (
          <CreditCardAmountRow label="Unused credit" value={unusedCredit} />
        )}
        <Text className="font-body text-caption text-muted">
          {`Closes on day ${card.closingDay} · Due on day ${card.dueDay}`}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open statement for ${name}`}
          className="min-h-11 items-center justify-center rounded-field border border-line p-2 active:opacity-75"
          onPress={() =>
            router.push({
              pathname: "/statement/[cardId]",
              params: { cardId: card.id },
            })
          }
        >
          <Text className="font-emphasis text-body text-forest">
            Open statement
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

export default function CreditCardList() {
  const router = useRouter();
  const state = useCreditCards();
  const purchaseState = useCreditCardPurchases();
  const bankTransactions = useBankTransactions();
  const today = useLocalToday();
  const cards = state.status === "ready" ? state.cards : [];
  const namesByCard = getCreditCardNames(cards);
  const availableByCard =
    purchaseState.status === "ready" && bankTransactions.status === "ready"
      ? getAvailableCreditByCard(
          cards,
          purchaseState.purchases,
          getCreditCardStatementPayments(bankTransactions.transactions),
          getLocalDateKey(today),
        )
      : undefined;
  const unavailableCredit =
    purchaseState.status === "failed" || bankTransactions.status === "failed"
      ? "Unavailable"
      : "Loading…";

  return (
    <Page title="My cards">
      {cards.length > 0 ? (
        <View className="gap-2">
          {cards.map((card) => {
            const available = availableByCard?.get(card.id);
            const unusedCredit =
              available === undefined
                ? 0n
                : getUnusedCreditInCents(card, available);
            return (
              <CreditCardRow
                key={card.id}
                card={card}
                name={namesByCard.get(card.id) ?? card.name}
                availableCredit={
                  available === undefined
                    ? unavailableCredit
                    : formatCreditCardAmount(available)
                }
                unusedCredit={
                  unusedCredit > 0n
                    ? formatCreditCardAmount(unusedCredit)
                    : undefined
                }
              />
            );
          })}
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
