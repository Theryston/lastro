import { Link, useRouter } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";

import { getLocalDateKey } from "../../shared/finance/local-date";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { useCreditCardRecurrences } from "../credit-card-recurrences/use-credit-card-recurrences";
import {
  formatCreditCardAmount,
  getAvailableCreditByCard,
  getCreditCardNames,
  getUnusedCreditInCents,
  type CreditCard,
} from "./credit-card";
import { getPostedCreditCardPurchases } from "./credit-card-purchase";
import {
  getCreditCardStatement,
  getEstimatedRemainingBalanceInCents,
} from "./credit-card-statement";
import { getCreditCardStatementPayments } from "./credit-card-statement-payment";
import { useCreditCardPurchaseRecords } from "./use-credit-card-purchases";
import { useCreditCards } from "./use-credit-cards";

function CreditCardMetric({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1 gap-0.5">
      <Text className="font-body text-caption text-muted">{label}</Text>
      <Text className="font-emphasis text-body text-ink">{value}</Text>
    </View>
  );
}

function CreditCardRow({
  card,
  name,
  remainingBalance,
  availableCredit,
  unusedCredit,
}: {
  card: CreditCard;
  name: string;
  remainingBalance: string;
  availableCredit: string;
  unusedCredit?: string;
}) {
  return (
    <Link
      href={{ pathname: "/statement/[cardId]", params: { cardId: card.id } }}
      push
      asChild
    >
      <Pressable accessibilityRole="link" className="active:opacity-75">
        <Card>
          <View className="gap-3">
            <View className="flex-row items-center gap-2.5">
              <View className="size-8 items-center justify-center rounded-field bg-mint">
                <Image
                  accessible={false}
                  source={require("../../shared/ui/assets/statement.png")}
                  tintColor={colors.forest}
                />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="font-emphasis text-body text-ink">{name}</Text>
                <Text className="font-body text-caption text-muted">
                  {`Closes day ${card.closingDay} · Due day ${card.dueDay}`}
                </Text>
              </View>
              <Image
                accessible={false}
                source={require("../../shared/ui/assets/chevron-right.png")}
                tintColor={colors.muted}
              />
            </View>
            <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <Text className="font-body text-caption text-muted">
                Remaining balance
              </Text>
              <Text className="shrink font-strong text-[20px] leading-[28px] tracking-[-1.03px] text-forest">
                {remainingBalance}
              </Text>
            </View>
            <View className="gap-2 rounded-field bg-paper px-3 py-2">
              <View className="flex-row gap-3">
                <CreditCardMetric
                  label="Available credit"
                  value={availableCredit}
                />
                <View className="w-px self-stretch bg-line" />
                <CreditCardMetric
                  label="Total limit"
                  value={formatCreditCardAmount(card.limitInCents)}
                />
              </View>
              {unusedCredit && (
                <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line pt-2">
                  <Text className="font-body text-caption text-muted">
                    Unused credit
                  </Text>
                  <Text className="font-emphasis text-body text-ink">
                    {unusedCredit}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}

export default function CreditCardList() {
  const router = useRouter();
  const state = useCreditCards();
  const purchaseState = useCreditCardPurchaseRecords();
  const recurrenceState = useCreditCardRecurrences();
  const bankTransactions = useBankTransactions();
  const today = getLocalDateKey(useLocalToday());
  const cards = state.status === "ready" ? state.cards : [];
  const namesByCard = getCreditCardNames(cards);
  const payments =
    bankTransactions.status === "ready"
      ? getCreditCardStatementPayments(bankTransactions.transactions)
      : undefined;
  const availableByCard =
    purchaseState.status === "ready" && payments
      ? getAvailableCreditByCard(
          cards,
          getPostedCreditCardPurchases(purchaseState.records),
          payments,
          today,
        )
      : undefined;
  const unavailableCredit =
    purchaseState.status === "failed" || bankTransactions.status === "failed"
      ? "Unavailable"
      : "Loading…";
  const unavailableBalance =
    recurrenceState.status === "failed" ? "Unavailable" : unavailableCredit;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="shrink font-emphasis text-section text-ink"
        >
          My cards
        </Text>
        <Button
          label="Add card"
          variant="compact"
          hitSlop={4}
          onPress={() => router.navigate("/add-credit-card")}
          icon={
            <Image
              accessible={false}
              className="size-3"
              source={require("../../shared/ui/assets/add.png")}
              tintColor={colors.positive}
            />
          }
        />
      </View>
      {cards.length > 0 ? (
        <View className="gap-2">
          {cards.map((card) => {
            const available = availableByCard?.get(card.id);
            const statement =
              purchaseState.status === "ready" &&
              recurrenceState.status === "ready" &&
              payments
                ? getCreditCardStatement(
                    card,
                    today,
                    purchaseState.records,
                    undefined,
                    recurrenceState.recurrences,
                    payments,
                  )
                : undefined;
            const unusedCredit =
              available === undefined
                ? 0n
                : getUnusedCreditInCents(card, available);
            return (
              <CreditCardRow
                key={card.id}
                card={card}
                name={namesByCard.get(card.id) ?? card.name}
                remainingBalance={
                  statement
                    ? formatCreditCardAmount(
                        getEstimatedRemainingBalanceInCents(statement),
                      )
                    : unavailableBalance
                }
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
    </View>
  );
}
