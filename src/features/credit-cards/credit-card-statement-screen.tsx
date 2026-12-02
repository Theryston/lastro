import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { BackLink } from "../../shared/ui/back-link";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { MonthSelector } from "../../shared/ui/month-selector";
import { Page } from "../../shared/ui/page";
import {
  CreditCardStatementBalance,
  CreditCardStatementDates,
  CreditCardStatementForecast,
  CreditCardStatementSummary,
} from "./credit-card-statement-panels";
import { CreditCardStatementTransactions } from "./credit-card-statement-transactions";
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

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  return (
    <Page
      includeBottomInset
      navigation={
        <BackLink label="Back" accessibilityLabel="Go back" onPress={goBack} />
      }
    >
      {state.status === "ready" ? (
        <>
          <MonthSelector
            date={state.statement.closingDate}
            previousMonth={state.statement.previousMonth}
            nextMonth={state.statement.nextMonth}
            onSelect={(month) => router.setParams({ month })}
            unit="statement"
          />
          <CreditCardStatementSummary
            title={state.cardName}
            statement={state.statement}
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
          <CreditCardStatementTransactions
            statement={state.statement}
            recurrences={state.recurrences}
          />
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
    </Page>
  );
}
