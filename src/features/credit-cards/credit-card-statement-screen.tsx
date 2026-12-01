import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Pressable, Text } from "react-native";

import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { Page } from "../../shared/ui/page";
import {
  CreditCardStatementBalance,
  CreditCardStatementDates,
  CreditCardStatementForecast,
  CreditCardStatementMonthSelector,
  CreditCardStatementSummary,
} from "./credit-card-statement-panels";
import {
  creditCardStatementMessages,
  useCreditCardStatement,
} from "./use-credit-card-statement";

export default function CreditCardStatementScreen() {
  const { cardId, month } = useLocalSearchParams<{
    cardId: string;
    month?: string;
  }>();
  const router = useRouter();
  const state = useCreditCardStatement(cardId, month);

  return (
    <Page title="My statement" date={state.today}>
      {state.status === "ready" ? (
        <>
          <CreditCardStatementMonthSelector
            statement={state.statement}
            onSelect={(month) => router.setParams({ month })}
          />
          <CreditCardStatementSummary
            title={state.cardName}
            statement={state.statement}
            footer={
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  router.push({
                    pathname: "/statement/[cardId]/transactions",
                    params: { cardId, month: state.statement.month },
                  })
                }
                className="min-h-12 flex-row items-center justify-between gap-2 bg-deep px-screen active:opacity-75"
              >
                <Text className="shrink font-emphasis text-body text-lime">
                  {state.statement.paymentHistory.length > 0
                    ? "View transactions and payments"
                    : "View card transactions"}
                </Text>
                <Image
                  accessible={false}
                  source={require("../../shared/ui/assets/chevron-right.png")}
                  tintColor={colors.lime}
                />
              </Pressable>
            }
          />
          <CreditCardStatementBalance statement={state.statement} />
          {(state.pendingPayment ||
            state.statement.status === "Open" ||
            state.statement.remainingBalanceInCents > 0n) && (
            <Button
              label={
                state.pendingPayment
                  ? "Resume payment"
                  : state.statement.status === "Open"
                    ? "Pay early"
                    : "Pay statement"
              }
              onPress={() => {
                const month = state.statement.month;
                router.setParams({ month });
                router.push({
                  pathname: "/statement-payments/[cardId]/[month]",
                  params: { cardId, month },
                });
              }}
            />
          )}
          {state.statement.status === "Open" && (
            <CreditCardStatementForecast statement={state.statement} />
          )}
          <CreditCardStatementDates statement={state.statement} />
        </>
      ) : (
        <Card>
          <Text
            accessibilityLiveRegion="polite"
            className="font-body text-body text-muted"
          >
            {creditCardStatementMessages[state.status]}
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
