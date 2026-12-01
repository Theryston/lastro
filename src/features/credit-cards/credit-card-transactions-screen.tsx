import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { BackLink } from "../../shared/ui/back-link";
import { Card } from "../../shared/ui/card";
import { MonthSelector } from "../../shared/ui/month-selector";
import { Page } from "../../shared/ui/page";
import {
  CreditCardStatementDates,
  CreditCardStatementSummary,
} from "./credit-card-statement-panels";
import { CreditCardStatementTransactions } from "./credit-card-statement-transactions";
import {
  creditCardStatementMessages,
  useCreditCardStatement,
} from "./use-credit-card-statement";

export default function CreditCardTransactionsScreen() {
  const { cardId, month } = useLocalSearchParams<{
    cardId: string;
    month?: string;
  }>();
  const router = useRouter();
  const state = useCreditCardStatement(cardId, month);

  function goBack() {
    if (router.canGoBack()) router.back();
    else
      router.replace({
        pathname: "/statement/[cardId]",
        params: { cardId, month },
      });
  }

  return (
    <Page
      date={state.today}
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
            title={
              state.statement.status === "Open"
                ? "Posted total"
                : "Statement total"
            }
            statement={state.statement}
          />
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
