import { useLocalSearchParams, useRouter } from "expo-router";
import { Text } from "react-native";

import { BackLink } from "../../shared/ui/back-link";
import { Card } from "../../shared/ui/card";
import { Page } from "../../shared/ui/page";
import {
  CreditCardStatementDates,
  CreditCardStatementMonthSelector,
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
      title={state.status === "ready" ? state.cardName : "Card transactions"}
      date={state.today}
      navigation={
        <BackLink label="Back" accessibilityLabel="Go back" onPress={goBack} />
      }
    >
      {state.status === "ready" ? (
        <>
          <CreditCardStatementMonthSelector
            statement={state.statement}
            onSelect={(month) => router.setParams({ month })}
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
