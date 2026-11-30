import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Pressable, Text } from "react-native";

import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatLocalMonth } from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import {
  CreditCardStatementDates,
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
          <Card>
            <Text className="text-center font-emphasis text-body text-ink">
              {formatLocalMonth(state.statement.closingDate)}
            </Text>
          </Card>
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
                  View card transactions
                </Text>
                <Image
                  accessible={false}
                  source={require("../../shared/ui/assets/chevron-right.png")}
                  tintColor={colors.lime}
                />
              </Pressable>
            }
          >
            {state.statement.purchases.length === 0 && (
              <Text className="mt-2 font-body text-body text-light">
                No purchases in this statement yet.
              </Text>
            )}
          </CreditCardStatementSummary>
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
