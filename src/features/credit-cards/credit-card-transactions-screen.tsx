import { useLocalSearchParams, useRouter } from "expo-router";
import { Image, Text, View } from "react-native";

import { BackLink } from "../../shared/ui/back-link";
import { Card } from "../../shared/ui/card";
import colors from "../../shared/ui/colors.json";
import { formatDateOnly, formatLocalMonth } from "../../shared/ui/local-date";
import { Page } from "../../shared/ui/page";
import { TransactionRow } from "../../shared/ui/transaction-row";
import { formatCreditCardAmount } from "./credit-card";
import {
  CreditCardStatementDates,
  CreditCardStatementSummary,
} from "./credit-card-statement-panels";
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
          <Card>
            <Text className="text-center font-emphasis text-body text-ink">
              {formatLocalMonth(state.statement.closingDate)}
            </Text>
          </Card>
          <CreditCardStatementSummary
            title="Statement total"
            statement={state.statement}
          />
          <CreditCardStatementDates statement={state.statement} />
          <View className="gap-2">
            <Text
              accessibilityRole="header"
              className="font-emphasis text-section text-ink"
            >
              Transactions
            </Text>
            <Card>
              {state.statement.purchases.length === 0 ? (
                <Text className="font-body text-body text-muted">
                  No purchases in this statement yet.
                </Text>
              ) : (
                state.statement.purchases.map((purchase) => (
                  <TransactionRow
                    key={purchase.id}
                    title={purchase.description}
                    detail={formatDateOnly(purchase.purchaseDate)}
                    amount={formatCreditCardAmount(purchase.amountInCents)}
                    icon={
                      <Image
                        accessible={false}
                        source={require("../../shared/ui/assets/statement.png")}
                        tintColor={colors.positive}
                        className="size-5"
                      />
                    }
                    onPress={() =>
                      router.push({
                        pathname: "/credit-card-purchases/[purchaseId]",
                        params: { purchaseId: purchase.id },
                      })
                    }
                  />
                ))
              )}
            </Card>
          </View>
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
